/**
 * Files photos in the store (src/lib/photoStore.ts; AGENTS.md, "The photo store") from their originals in imports/,
 * which is gitignored, and prints the Markdown that puts each on a page:
 *
 *     node scripts/importPhotos.ts [--json] [original ...]
 *     node scripts/importPhotos.ts --posters
 *
 * With no originals named, it imports every file in imports/. A photo is filed in its own format, as ExifTool reads it
 * from the file's contents, whatever its name, which has to be one the store takes (PHOTO_EXTENSIONS); next/image
 * re-encodes it for the browser that asks. A video, any file ExifTool reads as one, is filed as VP9 in WebM
 * (VIDEO_EXTENSIONS), at its full size, by FFmpeg (importVideo), which has to be on the PATH, with a poster, its first
 * frame blurred (makePoster). With --posters, it imports nothing, and makes every video's poster again from the video
 * as the store has it, as after a change to how posters are made.
 * With --json, it prints a line of JSON for each instead, `{ original, path, filed }`, for the photo-paste extension
 * (.vscode/extensions/photo-paste/), which runs it on a photo pasted or dropped into MDX.
 * Annotate a film scan with filmAnnotate.ts before importing it, since a photo is named by its original's bytes.
 *
 * For each, it takes the SHA-256 of the original's bytes; reads its camera, lens, film and exposure, and its
 * coordinates, which it reverse-geocodes to the nearest town offline (local-reverse-geocoder, from GeoNames' dumps,
 * which it downloads into node_modules/.cache/ the first time a photo has them), so that they never leave this machine
 * or reach the store; copies it into the store under its hash, stripped of every tag but those that say how to draw
 * it (DRAWING_TAGS), losslessly (STRIP_ARGS); checks that nothing else is left (strayTags) and that those tags and the
 * image are as they were (kept); and writes the sidecar beside it. A video is encoded rather than copied (importVideo),
 * by Google's settings for VP9, checked for stray tags the same way, and its sidecar holds its size too. A photo or a
 * video already in the store is left as it is, with its sidecar, which may have been edited by hand. The originals are
 * never moved, changed or deleted.
 *
 * The Markdown is `![](@/assets/...)`, its alt text left for you to write.
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { ExifTool, Tags } from "exiftool-vendored";
import JSON5 from "json5";
import geocoder, { type AddressObject } from "local-reverse-geocoder";
import sharp from "sharp";
import {
    contentPath, PHOTO_EXTENSIONS, photoPath, POSTER_EXTENSION, sidecarPath, type Sidecar, STORE_ROOT, storeEntry,
    VIDEO_EXTENSIONS,
} from "../src/lib/photoStore.ts";
import { exifTool, strayTags } from "./exiftool.ts";
import { ffmpeg, frameAt, probe, type ProbedStream, videoStreams } from "./ffmpeg.ts";

/** The repository's root, which the store's paths are from. */
const ROOT = join(import.meta.dirname, "..");

/** Where originals wait to be imported. */
const IMPORTS = join(ROOT, "imports");

/** Where GeoNames' dumps are kept between runs: node_modules/.cache/, which tools share for their caches. */
const GEONAMES_DUMPS = join(ROOT, "node_modules", ".cache", "local-reverse-geocoder");

/** What a photo's sidecar opens with. */
const SIDECAR_HEADER = `// What scripts/importPhotos.ts read from this photo's original, which src/mdx-components.tsx shows as its tooltip
// (src/lib/photoStore.ts). Edit it by hand if it's wrong: importing the original again leaves it as it is.
`;

/** What a video's sidecar opens with. */
const VIDEO_SIDECAR_HEADER = `// What scripts/importPhotos.ts read from this video's original, which src/mdx-components.tsx shows as its tooltip,
// and the video's size, which the page lays it out by (src/lib/photoStore.ts). Edit what it read by hand if it's
// wrong: importing the original again leaves it as it is. scripts/checkPhotoStore.ts checks the size against the video.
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

/** An original's tags, as exiftool-vendored reads them, with AnalogExif's Film (analogExif.config). */
type OriginalTags = Tags & { Film?: unknown };

/** What a photo's tooltip shows (Sidecar), from its original's tags. */
async function sidecarFrom(tags: OriginalTags): Promise<Sidecar> {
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
 * The metadata that says how to draw a photo, which stripping keeps: its ICC profile, which a browser needs to draw
 * its colors; a PNG's gamma (gAMA) and sRGB rendering intent (sRGB), which a browser draws a PNG without a profile
 * by; and its EXIF Orientation, which says which way up to draw it, as a browser and next/image do. ExifTool's `-all=`
 * deletes each of them, though it keeps a PNG's cHRM (ExifTool 13.64).
 */
const DRAWING_TAGS = ["ICC_Profile", "PNG:Gamma", "PNG:SRGBRendering", "EXIF:Orientation"];

/**
 * What strips a photo for the store: every tag deleted, then DRAWING_TAGS copied back from the file, byte for byte, as
 * exiftool-vendored's own deleteAllTags keeps a tag (`retain`). ExifTool puts a PNG's gAMA and sRGB back before its
 * PLTE and IDAT, where the PNG specification has them. ExifTool's way to leave a group out of `-all=`,
 * `--ICC_Profile:all`, deleted the profile anyway (exiftool-vendored 39.4.0, ExifTool 13.64): with no tags to write,
 * exiftool-vendored's write puts `-FileName<FileName` before the arguments it's given, a copy, which ExifTool then
 * takes the exclusion to belong to.
 */
const STRIP_ARGS = ["-all=", ...DRAWING_TAGS.map((tag) => `-${tag}<${tag}`)];

/** The SHA-256 of the pixels of every frame of `photo`, as sharp decodes them. */
async function pixelHash(photo: string): Promise<string> {
    const pixels = await sharp(photo, { animated: true }).raw().toBuffer();
    return createHash("sha256").update(pixels).digest("hex");
}

/**
 * What stripping has to keep of a photo, by name: DRAWING_TAGS, a binary one base64-encoded, and the SHA-256 of its
 * image data. ExifTool takes that of the image alone, leaving out its metadata (ImageDataHash), but not of a GIF's, so
 * a GIF's is its pixels' (pixelHash).
 */
async function kept(exiftool: ExifTool, photo: string): Promise<Record<string, unknown>> {
    const tags = await exiftool.readRaw<Record<string, unknown>>(photo, {
        readArgs: ["-b", ...DRAWING_TAGS.map((tag) => `-${tag}`), "-ImageDataHash", "-api", "ImageHashType=SHA256"],
    });
    // readRaw names a tag without its group.
    const names = DRAWING_TAGS.map((tag) => tag.slice(tag.indexOf(":") + 1));
    return {
        ...Object.fromEntries(names.map((name) => [name, tags[name]])),
        ImageData: tags.ImageDataHash ?? await pixelHash(photo),
    };
}

/** Whether `path` exists. */
async function exists(path: string): Promise<boolean> {
    return stat(path).then(() => true, () => false);
}

/**
 * The CRF a video is encoded at: Google's target quality for 1,080 lines (developers.google.com/media/vp9/settings/vod,
 * "Encoder Settings for CQ Encoding," read 2026-12-08), which the dl30rock recordings, 3840 by 1080 at 60 frames a
 * second, were measured at about (2026-12-08): VMAF 96.4 at CRF 32 against their HEVC masters, where nothing scored
 * above 97.3, with every frame within a point of the clip's mean, at 1.6 and 1.9 MB for 5 s. Parker tunes it.
 */
const VIDEO_CRF = 31;

/**
 * The rest of Google's recommended settings for VP9 on demand, from the same page: two passes at `-quality good`,
 * the first at speed 4 and the second at speed 1 below 720 lines and 2 from 720 up; at most 240 frames between
 * keyframes; and a tile column for each 256 pixels of width, as many as a power of two fits, with a thread for each,
 * which is the page's table of tiles and threads, row by row. Quality is constant, `-b:v 0`, without the page's caps
 * on bitrate, which are for streaming a long video.
 */
function vp9Args(width: number, height: number, pass: 1 | 2): string[] {
    const tileColumns = Math.max(0, Math.floor(Math.log2(width / 256)));
    return [
        "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(VIDEO_CRF), "-quality", "good",
        "-speed", pass === 1 ? "4" : height < 720 ? "1" : "2", "-g", "240",
        "-tile-columns", String(tileColumns), "-threads", String(2 ** tileColumns), "-row-mt", "1",
    ];
}

/**
 * The transfers of HDR video, PQ's and HLG's, as ffprobe names them. The store's encoding draws an original's colors as
 * BT.709's, the colors of HD video, converting only its matrix, so it turns an original away that has one of these, or
 * BT.2020's primaries, which would need converting first.
 */
const HDR_TRANSFERS = new Set(["smpte2084", "arib-std-b67"]);

/**
 * How a video is encoded beyond VP9's own settings: its first video stream alone, its sound dropped, since the page
 * plays it muted, and every tag, chapter and version string left out (`-bitexact`). Its pixels are 8-bit 4:2:0 at
 * video's own range, limited, which every browser draws, rather than the full range a screen recording may have, and
 * its colors BT.709's, its matrix converted from the original's, which an original without one is taken to have.
 */
function encodeArgs(stream: ProbedStream): string[] {
    const matrix = stream.color_space && stream.color_space !== "unknown" ? "auto" : "bt709";
    return [
        "-map", "0:v:0", "-an", "-sn", "-dn", "-map_metadata", "-1", "-map_chapters", "-1",
        "-fflags", "+bitexact", "-flags:v", "+bitexact",
        "-vf", `scale=in_color_matrix=${matrix}:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
        "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    ];
}

/**
 * How far a video's poster is blurred: a Gaussian's standard deviation, as a share of the poster's long edge. It
 * started as far as StillPlaceholder blurs a still's blocks, 14 px across a viewport 800 px wide (Parker, 2026-12-08),
 * which on dl30rock's clips, 3840 px wide, is a standard deviation of 67 px. Parker tunes it, and `--posters` makes
 * every poster again.
 */
const POSTER_BLUR = 14 / 800;

/**
 * The quality a poster is encoded at, as a lossy WebP: sharp's default. Lossy, since a blur compresses badly losslessly:
 * dl30rock's posters, at their full 3840 by 1080, were 23 KB as lossy WebP at this quality, and 470 KB as lossless WebP
 * and 834 KB as PNG (2026-12-08). Parker had them made at half size only if they compressed badly (2026-12-08), which
 * would have made them 8 KB. AVIF was 11 KB, but the OpenGraph images' Takumi 2.22.1 draws no AVIF.
 */
const POSTER_QUALITY = 80;

/**
 * Makes the poster of the video with `hash` (POSTER_EXTENSION), from its first frame as the store has it, so that it's
 * the frame the page shows, at the video's full size.
 */
async function makePoster(hash: string): Promise<void> {
    const [extension] = VIDEO_EXTENSIONS;
    const frame = sharp(await frameAt(join(ROOT, photoPath(hash, extension)), 0));
    const { width = 0, height = 0 } = await frame.metadata();
    await frame
        .blur(POSTER_BLUR * Math.max(width, height))
        .webp({ quality: POSTER_QUALITY })
        .toFile(join(ROOT, photoPath(hash, POSTER_EXTENSION)));
}

/**
 * Encodes `original`, a video, to VP9 in WebM at `video`, by two passes in a folder of the temporary directory's own,
 * so that a failed encode leaves nothing in the store. Gives the video's size.
 */
async function encodeVideo(original: string, video: string): Promise<{ width: number; height: number }> {
    const [stream] = videoStreams(await probe(original));
    if (!stream?.width || !stream.height) throw new Error(`${relative(ROOT, original)} has no video FFmpeg can read`);
    if (HDR_TRANSFERS.has(stream.color_transfer ?? "") || stream.color_primaries === "bt2020") {
        throw new Error(`${relative(ROOT, original)} is HDR or BT.2020, which the store doesn't convert: convert it to `
            + "BT.709 first");
    }
    if (stream.sample_aspect_ratio && !["1:1", "0:1"].includes(stream.sample_aspect_ratio)) {
        throw new Error(`${relative(ROOT, original)}'s pixels aren't square (${stream.sample_aspect_ratio}): scale it `
            + "to square pixels first");
    }
    const folder = await mkdtemp(join(tmpdir(), "import-video-"));
    try {
        const log = join(folder, "pass");
        const encoded = join(folder, "video.webm");
        const common = ["-i", original, ...encodeArgs(stream), "-passlogfile", log];
        await ffmpeg([...common, ...vp9Args(stream.width, stream.height, 1), "-pass", "1", "-f", "null", "-"]);
        await ffmpeg([...common, ...vp9Args(stream.width, stream.height, 2), "-pass", "2", encoded]);
        const [result] = videoStreams(await probe(encoded));
        if (result?.codec_name !== "vp9" || !result.width || !result.height) {
            throw new Error(`encoding ${relative(ROOT, original)} made no VP9 video`);
        }
        await mkdir(dirname(video), { recursive: true });
        await copyFile(encoded, video);
        return { width: result.width, height: result.height };
    } finally {
        await rm(folder, { recursive: true, force: true });
    }
}

/**
 * Files `original`, a video, in the store as VP9 in WebM, encoded anew whatever it was (encodeVideo), if it isn't
 * already, with its sidecar, which holds its size too, and its poster (makePoster), and says how content names it, and
 * whether it was already.
 */
async function importVideo(exiftool: ExifTool, original: string, tags: OriginalTags, hash: string)
    : Promise<{ path: string; filed: boolean }> {
    const [extension] = VIDEO_EXTENSIONS;
    const video = join(ROOT, photoPath(hash, extension));
    const poster = join(ROOT, photoPath(hash, POSTER_EXTENSION));
    if (await exists(video)) return { path: contentPath(hash, extension), filed: false };

    const sidecar = await sidecarFrom(tags);
    const size = await encodeVideo(original, video);
    try {
        const stray = await strayTags(exiftool, video);
        if (stray.length) throw new Error(`encoding ${relative(ROOT, original)} left ${stray.join(", ")}`);
        await makePoster(hash);
        await writeFile(join(ROOT, sidecarPath(hash)),
            VIDEO_SIDECAR_HEADER + JSON5.stringify({ ...sidecar, ...size }, null, 4) + "\n");
    } catch (error) {
        await Promise.all([rm(video, { force: true }), rm(poster, { force: true })]);
        throw error;
    }
    return { path: contentPath(hash, extension), filed: true };
}

/** The hashes of every video in the store. */
async function storedVideos(): Promise<string[]> {
    const files = await readdir(join(ROOT, STORE_ROOT), { recursive: true });
    return files.map((file) => storeEntry(`${STORE_ROOT}/${file.replaceAll("\\", "/")}`))
        .filter((entry) => entry?.kind === "video")
        .map((entry) => entry!.hash);
}

/** Files `original` in the store, if it isn't already, and says how content names it, and whether it was already. */
async function importPhoto(exiftool: ExifTool, original: string): Promise<{ path: string; filed: boolean }> {
    const tags: OriginalTags = await exiftool.read(original);
    const extension = String(tags.FileTypeExtension ?? "").toLowerCase();
    const isVideo = String(tags.MIMEType ?? "").startsWith("video/");
    if (!PHOTO_EXTENSIONS.includes(extension) && !isVideo) {
        throw new Error(`${relative(ROOT, original)} isn't in a format the store takes (${PHOTO_EXTENSIONS.join(", ")}, `
            + `or a video): ExifTool reads it as ${tags.FileType ?? "nothing it knows"}`);
    }
    const hash = createHash("sha256").update(await readFile(original)).digest("hex");
    if (isVideo) return importVideo(exiftool, original, tags, hash);
    const photo = join(ROOT, photoPath(hash, extension));
    if (await exists(photo)) return { path: contentPath(hash, extension), filed: false };

    const sidecar = await sidecarFrom(tags);
    await mkdir(dirname(photo), { recursive: true });
    await copyFile(original, photo);
    try {
        await exiftool.write(photo, {}, { writeArgs: [...STRIP_ARGS, "-overwrite_original"] });
        const stray = await strayTags(exiftool, photo);
        if (stray.length) throw new Error(`stripping ${relative(ROOT, original)} left ${stray.join(", ")}`);
        const [before, after] = await Promise.all([kept(exiftool, original), kept(exiftool, photo)]);
        const changed = Object.keys(before).filter((name) => before[name] !== after[name]);
        if (changed.length) throw new Error(`stripping ${relative(ROOT, original)} changed its ${changed.join(", ")}`);
        await writeFile(join(ROOT, sidecarPath(hash)), SIDECAR_HEADER + JSON5.stringify(sidecar, null, 4) + "\n");
    } catch (error) {
        await rm(photo, { force: true });
        throw error;
    }
    return { path: contentPath(hash, extension), filed: true };
}

const { values: { json, posters }, positionals } = parseArgs({
    allowPositionals: true,
    options: { json: { type: "boolean", default: false }, posters: { type: "boolean", default: false } },
});

if (posters) {
    for (const hash of await storedVideos()) {
        await makePoster(hash);
        console.log(photoPath(hash, POSTER_EXTENSION));
    }
} else {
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
}
