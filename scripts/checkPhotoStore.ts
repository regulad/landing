/**
 * Checks files in the photo store (src/lib/photoStore.ts; AGENTS.md, "Content") before they're committed. pre-commit
 * runs it on every staged file in src/assets/ (.pre-commit-config.yaml), so it's the one script here that something
 * other than a person runs; by hand, it takes the files to check:
 *
 *     node scripts/checkPhotoStore.ts src/assets/3f/3f….jpg [...]
 *
 * Every file in src/assets/ has to be a photo, a video, a sidecar or a video's poster, named by a hash in the folder of
 * its first two characters. A photo, a video or a poster has to be in the format its extension names, as ExifTool reads
 * it from its contents, carry no metadata but what says how it decodes and how it's drawn (strayTags), and have its
 * sidecar beside it; a sidecar has to parse as JSON5, and have its photo or video beside it. A video also has to be VP9
 * and nothing else, as ffprobe reads it, which has to be on the PATH, its sidecar has to give its size, and it has to
 * have its poster beside it, which has to be its size and have it beside it. A photo's or a video's name can't be
 * checked against its contents, since it's the hash of its original, which isn't committed, and a poster isn't checked
 * against its video's first frame, which importPhotos.ts --posters makes it from again.
 */
import { readFile, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import JSON5 from "json5";
import {
    filedPhotoPath, photoPath, POSTER_EXTENSION, type Sidecar, sidecarPath, storeEntry, VIDEO_EXTENSIONS,
} from "../src/lib/photoStore.ts";
import { exifTool, strayTags } from "./exiftool.ts";
import { probe } from "./ffmpeg.ts";

/** The repository's root, which pre-commit gives the files' paths from. */
const ROOT = join(import.meta.dirname, "..");

/** Whether `path`, from the repository's root, exists. */
async function exists(path: string): Promise<boolean> {
    return stat(join(ROOT, path)).then(() => true, () => false);
}

/** The sidecar at `path`, from the repository's root, or undefined if it doesn't parse as JSON5 or isn't there. */
async function sidecarAt(path: string): Promise<Sidecar | undefined> {
    return readFile(join(ROOT, path), "utf8").then((text) => JSON5.parse<Sidecar>(text), () => undefined);
}

/**
 * What's wrong with `path`, a video in the store from the repository's root, beyond what's wrong with any photo: that
 * it isn't VP9 and nothing else, that its sidecar doesn't give its size, or that it has no poster.
 */
async function videoProblems(path: string, hash: string, sidecar: Sidecar | undefined): Promise<string[]> {
    const { streams } = await probe(join(ROOT, path));
    const [stream] = streams;
    const vp9 = streams.length === 1 && stream.codec_type === "video" && stream.codec_name === "vp9";
    const sized = sidecar === undefined || (sidecar.width === stream?.width && sidecar.height === stream?.height);
    return [
        ...(vp9 ? [] : [`isn't VP9 video alone: it has ${streams.map((s) => s.codec_name).join(", ")}`]),
        ...(sized ? [] : [`isn't the size its sidecar gives: ${stream?.width}x${stream?.height}`]),
        ...(await exists(photoPath(hash, POSTER_EXTENSION)) ? [] : ["has no poster: make it with importPhotos.ts --posters"]),
    ];
}

/**
 * What's wrong with a video's poster, `hash`'s, beyond what's wrong with any photo: that it has no video, or that it
 * isn't the size the video's sidecar gives, `width` by `height` as ExifTool reads it.
 */
async function posterProblems(hash: string, sidecar: Sidecar | undefined, width: unknown, height: unknown)
    : Promise<string[]> {
    const [extension] = VIDEO_EXTENSIONS;
    const sized = sidecar === undefined || (sidecar.width === width && sidecar.height === height);
    return [
        ...(await exists(photoPath(hash, extension)) ? [] : ["has no video"]),
        ...(sized ? [] : [`isn't the size its video's sidecar gives: ${width}x${height}`]),
    ];
}

/** What's wrong with `path`, a file in src/assets/ from the repository's root. */
async function problems(exiftool: ReturnType<typeof exifTool>, path: string): Promise<string[]> {
    const entry = storeEntry(path.replaceAll("\\", "/"));
    if (!entry) {
        return ["isn't a photo, a video, a sidecar or a poster named by its hash: file them with scripts/importPhotos.ts"];
    }
    if (entry.kind !== "sidecar") {
        const { FileType, FileTypeExtension, ImageWidth, ImageHeight } = await exiftool.read(join(ROOT, path));
        const format = String(FileTypeExtension ?? "").toLowerCase();
        const stray = await strayTags(exiftool, join(ROOT, path));
        const sidecar = await sidecarAt(sidecarPath(entry.hash));
        return [
            ...(`.${format}` === extname(path) ? [] : [`is ${FileType ?? "nothing ExifTool knows"}, not its extension's format`]),
            ...(stray.length ? [`carries metadata: ${stray.join(", ")}`] : []),
            ...(await exists(sidecarPath(entry.hash)) ? [] : ["has no sidecar"]),
            ...(entry.kind === "video" ? await videoProblems(path, entry.hash, sidecar) : []),
            ...(entry.kind === "poster" ? await posterProblems(entry.hash, sidecar, ImageWidth, ImageHeight) : []),
        ];
    }
    const parses = (await sidecarAt(path)) !== undefined;
    return [
        ...(parses ? [] : ["doesn't parse as JSON5"]),
        ...(filedPhotoPath(ROOT, entry.hash) ? [] : ["has no photo or video"]),
    ];
}

const exiftool = exifTool();
let failed = false;
try {
    for (const path of process.argv.slice(2)) {
        for (const problem of await problems(exiftool, path)) {
            console.error(`${path} ${problem}`);
            failed = true;
        }
    }
} finally {
    await exiftool.end();
}
process.exit(failed ? 1 : 0);
