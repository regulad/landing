/**
 * Files photos in the store (src/lib/photoStore.ts; AGENTS.md, "Content") from their originals in imports/, which is
 * gitignored, and prints the Markdown that puts each on a page:
 *
 *     node scripts/importPhotos.ts [--json] [original ...]
 *
 * With no originals named, it imports every file in imports/. Each has to be a JPEG; convert anything else first.
 * With --json, it prints a line of JSON for each instead, `{ original, path, filed }`, for the photo-paste extension
 * (.vscode/extensions/photo-paste/), which runs it on a photo pasted or dropped into MDX.
 * Annotate a film scan with filmAnnotate.ts before importing it, since a photo is named by its original's bytes.
 *
 * For each, it takes the SHA-256 of the original's bytes; reads its camera, lens, film and exposure, and its
 * coordinates, which it reverse-geocodes to the nearest town offline (local-reverse-geocoder, from GeoNames' dumps,
 * which it downloads into node_modules/.cache/ the first time a photo has them), so that they never leave this machine
 * or reach the store; copies it into the store under its hash, stripped of every tag but its ICC profile, losslessly
 * (STRIP_ARGS), since a browser needs the profile to draw its colours; checks that nothing else is left (strayTags)
 * and that the profile and the image are as they were (kept); and writes the sidecar beside it. A photo already in the store is left as it is, with its
 * sidecar, which may have been edited by hand. The originals are never moved, changed or deleted.
 *
 * The Markdown is `![](@/assets/…)`, its alt text left for you to write.
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { ExifTool, Tags } from "exiftool-vendored";
import JSON5 from "json5";
import geocoder, { type AddressObject } from "local-reverse-geocoder";
import { contentPath, photoPath, sidecarPath, type Sidecar } from "../src/lib/photoStore.ts";
import { exifTool, strayTags } from "./exiftool.ts";

/** The repository's root, which the store's paths are from. */
const ROOT = join(import.meta.dirname, "..");

/** Where originals wait to be imported. */
const IMPORTS = join(ROOT, "imports");

/** Where GeoNames' dumps are kept between runs: node_modules/.cache/, which tools share for their caches. */
const GEONAMES_DUMPS = join(ROOT, "node_modules", ".cache", "local-reverse-geocoder");

/** What a sidecar opens with. */
const SIDECAR_HEADER = `// What scripts/importPhotos.ts read from this photo's original, which src/mdx-components.tsx shows as its tooltip
// (src/lib/photoStore.ts). Edit it by hand if it's wrong: importing the original again leaves it as it is.
`;

/** English names of countries, by ISO 3166-1 code. */
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

let geocoderLoaded: Promise<void> | undefined;

/**
 * The nearest town to a point, with its region and country, from GeoNames' towns of 1,000 people or more
 * (local-reverse-geocoder's default), loaded the first time it's asked for.
 */
async function placeName(latitude: number, longitude: number): Promise<string | undefined> {
    // The geocoder makes only the last folder of dumpDirectory, and node_modules/.cache/ may not be there yet.
    geocoderLoaded ??= mkdir(GEONAMES_DUMPS, { recursive: true }).then(() => new Promise((resolve) => geocoder.init({
        dumpDirectory: GEONAMES_DUMPS,
        load: { admin1: true, admin2: false, admin3And4: false, alternateNames: false },
    }, resolve)));
    await geocoderLoaded;
    const town = await new Promise<AddressObject | undefined>((resolve, reject) => {
        geocoder.lookUp({ latitude, longitude }, 1, (error: Error | null, addresses?: AddressObject[][]) => {
            if (error) reject(error);
            else resolve(addresses?.[0]?.[0]);
        });
    });
    if (!town) return undefined;
    // An object once admin1 is loaded; the code alone if GeoNames has no name for it.
    const region = typeof town.admin1Code === "object" ? town.admin1Code.name : undefined;
    return [town.name, region, countryNames.of(town.countryCode)].filter(Boolean).join(", ");
}

/** The camera, as its maker names it: the model alone if it repeats the maker's name ("NIKON Z 6"). */
function cameraName(make: string | undefined, model: string | undefined): string | undefined {
    if (!make || !model) return model || make || undefined;
    const maker = make.split(" ")[0].toLowerCase();
    return model.toLowerCase().startsWith(maker) ? model : `${make} ${model}`;
}

/** A positive number from a tag ExifTool may give as text ("40.0 mm"), or undefined. */
function positive(value: unknown): number | undefined {
    const number = typeof value === "number" ? value : Number.parseFloat(String(value));
    return Number.isFinite(number) && number > 0 ? number : undefined;
}

/** A tag's text, or undefined if it has none. */
function text(value: unknown): string | undefined {
    return value === undefined || value === null || String(value).trim() === "" ? undefined : String(value).trim();
}

/** What `original`'s tooltip shows (Sidecar), from its metadata. */
async function readSidecar(exiftool: ExifTool, original: string): Promise<Sidecar> {
    const tags: Tags & { Film?: unknown } = await exiftool.read(original);
    const latitude = tags.GPSLatitude;
    const longitude = tags.GPSLongitude;
    return {
        camera: cameraName(text(tags.Make), text(tags.Model)),
        // LensID is ExifTool's name for the lens, from the maker's notes where the standard tags don't say.
        lens: text(tags.LensID) ?? text(tags.LensModel),
        film: text(tags.Film),
        focalLength: positive(tags.FocalLength),
        fNumber: positive(tags.FNumber),
        exposureTime: text(tags.ExposureTime),
        iso: positive(tags.ISO),
        place: typeof latitude === "number" && typeof longitude === "number"
            ? await placeName(latitude, longitude)
            : undefined,
    };
}

/**
 * What strips a photo for the store: every tag deleted, then its ICC profile copied back from the file, byte for byte,
 * as exiftool-vendored's own deleteAllTags keeps a tag (`retain`). ExifTool's way to leave a group out of `-all=`,
 * `--ICC_Profile:all`, deleted the profile anyway (exiftool-vendored 39.4.0, ExifTool 13.64): with no tags to write,
 * exiftool-vendored's write puts `-FileName<FileName` before the arguments it's given, a copy, which ExifTool then
 * takes the exclusion to belong to.
 */
const STRIP_ARGS = ["-all=", "-ICC_Profile<ICC_Profile"];

/**
 * What stripping has to keep of a photo: its ICC profile, base64-encoded, and the SHA-256 of its image data, which
 * ExifTool takes of the image alone, leaving out its metadata (ImageDataHash).
 */
async function kept(exiftool: ExifTool, photo: string): Promise<{ ICC_Profile?: unknown; ImageDataHash?: unknown }> {
    return exiftool.readRaw(photo, { readArgs: ["-b", "-ICC_Profile", "-ImageDataHash", "-api", "ImageHashType=SHA256"] });
}

/** Whether `path` exists. */
async function exists(path: string): Promise<boolean> {
    return stat(path).then(() => true, () => false);
}

/** Files `original` in the store, if it isn't already, and says how content names it, and whether it was already. */
async function importPhoto(exiftool: ExifTool, original: string): Promise<{ path: string; filed: boolean }> {
    if (!/\.jpe?g$/i.test(original)) {
        throw new Error(`${relative(ROOT, original)} isn't a JPEG: convert it to one first`);
    }
    const hash = createHash("sha256").update(await readFile(original)).digest("hex");
    const photo = join(ROOT, photoPath(hash));
    if (await exists(photo)) return { path: contentPath(hash), filed: false };

    const sidecar = await readSidecar(exiftool, original);
    await mkdir(dirname(photo), { recursive: true });
    await copyFile(original, photo);
    try {
        await exiftool.write(photo, {}, { writeArgs: [...STRIP_ARGS, "-overwrite_original"] });
        const stray = await strayTags(exiftool, photo);
        if (stray.length) throw new Error(`stripping ${relative(ROOT, original)} left ${stray.join(", ")}`);
        const [before, after] = await Promise.all([kept(exiftool, original), kept(exiftool, photo)]);
        if (before.ICC_Profile !== after.ICC_Profile || before.ImageDataHash !== after.ImageDataHash) {
            throw new Error(`stripping ${relative(ROOT, original)} changed its ICC profile or its image data`);
        }
        await writeFile(join(ROOT, sidecarPath(hash)), SIDECAR_HEADER + JSON5.stringify(sidecar, null, 4) + "\n");
    } catch (error) {
        await rm(photo, { force: true });
        throw error;
    }
    return { path: contentPath(hash), filed: true };
}

const { values: { json }, positionals } = parseArgs({
    allowPositionals: true,
    options: { json: { type: "boolean", default: false } },
});
const originals = positionals.length
    ? positionals.map((original) => resolve(original))
    : (await readdir(IMPORTS, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
        .map((entry) => join(IMPORTS, entry.name));

const exiftool = exifTool();
try {
    for (const original of originals) {
        const { path, filed } = await importPhoto(exiftool, original);
        console.log(json
            ? JSON.stringify({ original, path, filed })
            : `${relative(ROOT, original)}${filed ? "" : " (already in the store)"}\n    ![](${path})`);
    }
} finally {
    await exiftool.end();
}
