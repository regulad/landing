/**
 * Writes a film scan's camera and film into it, where it doesn't say them already, for importPhotos.ts to read into
 * its sidecar:
 *
 *     node scripts/filmAnnotate.ts --make Fujica --model "DL-100 Date" --film "Kentmere 400" imports/scan.jpg [...]
 *
 * --make and --model go in EXIF's Make and Model, and --film in XMP-AnalogExif:Film (analogExif.config), which holds
 * the film's maker and name. Any may be left out. A tag the scan already has a value for keeps it, and the scan is
 * changed in place, losslessly: ExifTool rewrites its metadata, not its image.
 *
 * Annotate a scan before importing it. A photo is named by its original's bytes, which this changes, so a scan that's
 * already in the store would be filed again under a new name; it warns of that, and the old one is yours to remove.
 */
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Tags, WriteTags } from "exiftool-vendored";
import { photoPath } from "../src/lib/photoStore.ts";
import { exifTool } from "./exiftool.ts";

/** The repository's root, which the store's paths are from. */
const ROOT = join(import.meta.dirname, "..");

const { values, positionals } = parseArgs({
    options: { make: { type: "string" }, model: { type: "string" }, film: { type: "string" } },
    allowPositionals: true,
});

/** The tags to write, by the name ExifTool writes them by, and their values. */
const wanted = Object.entries({ Make: values.make, Model: values.model, "XMP-AnalogExif:Film": values.film })
    .filter((entry): entry is [string, string] => entry[1] !== undefined);

if (!positionals.length || !wanted.length) {
    console.error("Usage: node scripts/filmAnnotate.ts [--make MAKE] [--model MODEL] [--film FILM] scan.jpg [...]");
    process.exit(2);
}

const exiftool = exifTool();
try {
    for (const scan of positionals.map((path) => resolve(path))) {
        const name = relative(ROOT, scan);
        const hash = createHash("sha256").update(await readFile(scan)).digest("hex");
        if (await stat(join(ROOT, photoPath(hash))).then(() => true, () => false)) {
            console.warn(`${name} is already in the store as ${photoPath(hash)}: importing it again files it anew`);
        }

        const tags: Tags & { Film?: unknown } = await exiftool.read(scan);
        const current: Record<string, unknown> = { Make: tags.Make, Model: tags.Model, "XMP-AnalogExif:Film": tags.Film };
        const missing = wanted.filter(([tag]) => current[tag] === undefined || String(current[tag]).trim() === "");
        for (const [tag] of wanted.filter((entry) => !missing.includes(entry))) {
            console.log(`${name}: keeps its ${tag}, ${String(current[tag])}`);
        }
        if (missing.length) {
            await exiftool.write(scan, Object.fromEntries(missing) as WriteTags, { writeArgs: ["-overwrite_original"] });
            console.log(`${name}: wrote ${missing.map(([tag, value]) => `${tag} ${value}`).join(", ")}`);
        }
    }
} finally {
    await exiftool.end();
}
