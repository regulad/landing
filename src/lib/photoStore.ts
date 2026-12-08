// The photo store: the site's photos and videos, in src/assets/, which content and pages import by the `@/` alias. A
// photo is kept in its own format, one of PHOTO_EXTENSIONS, and a video as VP9 in WebM (VIDEO_EXTENSIONS), at full size
// either way. Each is named by the SHA-256 of its original's bytes, in a folder named by the hash's first two characters,
// and stripped of all metadata but what says how to draw it, with a JSON5 sidecar beside it holding what its tooltip
// shows, and a video's size, and a video's poster beside it too (POSTER_EXTENSION; AGENTS.md, "The photo store"). scripts/importPhotos.ts files a photo or a video in it,
// scripts/checkPhotoStore.ts checks it before a commit, and src/mdx-components.tsx draws each one's tooltip from its
// sidecar. Node.js runs the scripts and rehypePhotoStore.ts as they are, so this imports nothing Node.js can't load by
// itself.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import JSON5 from "json5";

/** The store's folder in src/, and so under the `@/` alias. */
const STORE_FOLDER = "assets";

/** The store's folder, from the repository's root. */
export const STORE_ROOT = `src/${STORE_FOLDER}`;

/**
 * The formats the store takes, by the extension a photo in each is filed under, which is ExifTool's FileTypeExtension
 * for it, from its contents: JPEG, PNG (an animated one too), WebP, GIF and AVIF. next/image takes each as a static
 * import and re-encodes it for the browser that asks, and ExifTool can strip each (scripts/exiftool.ts).
 */
export const PHOTO_EXTENSIONS: readonly string[] = ["jpg", "png", "webp", "gif", "avif"];

/**
 * The format the store takes for a video, by its extension, which is ExifTool's FileTypeExtension for it: WebM, its
 * video VP9 and nothing else, which every browser in scope plays (Parker, 2026-12-08). importPhotos.ts encodes a video
 * to it. Both bundlers import one as its URL (next.config.ts), since next/image takes no video.
 */
export const VIDEO_EXTENSIONS: readonly string[] = ["webm"];

/** Every format the store takes, a photo's or a video's. */
const MEDIA_EXTENSIONS: readonly string[] = [...PHOTO_EXTENSIONS, ...VIDEO_EXTENSIONS];

/**
 * What a video's poster is filed under, beside it, after its hash: its first frame, blurred, as a lossy WebP, which
 * importPhotos.ts makes from the video as it's filed, and which the page draws under the video until its first frame
 * is decoded, and in its place in the OpenGraph images (Parker, 2026-12-08). It's a sidecar, as the JSON5 one is, with
 * no hash of its own.
 */
export const POSTER_EXTENSION = "poster.webp";

/**
 * A path in the store, from the repository's root (`src/`) or by the `@/` alias, as content names a photo or a video:
 * the folder of a hash's first two characters, then the hash and one of MEDIA_EXTENSIONS for the photo or video,
 * `json5` for its sidecar, or POSTER_EXTENSION for a video's poster.
 */
const STORE_PATH = new RegExp(
    String.raw`^(?:src|@)/${STORE_FOLDER}/([0-9a-f]{2})/(\1[0-9a-f]{62})\.(${MEDIA_EXTENSIONS.join("|")}|json5|${POSTER_EXTENSION.replaceAll(".", String.raw`\.`)})$`,
);

/** A file in the store: a photo, a video, the sidecar of either, or a video's poster, and the photo's or video's hash. */
export type StoreEntry = { hash: string; kind: "photo" | "video" | "sidecar" | "poster" };

/** What `path`, from the repository's root or by the `@/` alias, names in the store, or undefined if it's not in it. */
export function storeEntry(path: string): StoreEntry | undefined {
    const match = STORE_PATH.exec(path);
    if (!match) return undefined;
    const [, , hash, extension] = match;
    const kind =
        extension === "json5" ? "sidecar"
        : extension === POSTER_EXTENSION ? "poster"
        : VIDEO_EXTENSIONS.includes(extension) ? "video"
        : "photo";
    return { hash, kind };
}

/**
 * The path of the photo or video with `hash`, filed under `extension` (PHOTO_EXTENSIONS or VIDEO_EXTENSIONS), or of a
 * video's poster (POSTER_EXTENSION), from the repository's root.
 */
export function photoPath(hash: string, extension: string): string {
    return `${STORE_ROOT}/${hash.slice(0, 2)}/${hash}.${extension}`;
}

/**
 * The path of the photo or video with `hash` that's in the store under `root`, the repository's root, from it, or
 * undefined if none is.
 */
export function filedPhotoPath(root: string, hash: string): string | undefined {
    return MEDIA_EXTENSIONS.map((extension) => photoPath(hash, extension)).find((path) => existsSync(join(root, path)));
}

/** The path of the sidecar of the photo or video with `hash`, from the repository's root. */
export function sidecarPath(hash: string): string {
    return `${STORE_ROOT}/${hash.slice(0, 2)}/${hash}.json5`;
}

/**
 * How content and pages name the photo or video with `hash`, filed under `extension` (PHOTO_EXTENSIONS or
 * VIDEO_EXTENSIONS), or a video's poster (POSTER_EXTENSION), by the `@/` alias: `![alt](@/assets/3f/3f....jpg)` in
 * Markdown.
 */
export function contentPath(hash: string, extension: string): string {
    return `@/${STORE_FOLDER}/${hash.slice(0, 2)}/${hash}.${extension}`;
}

/**
 * What a photo's or video's sidecar holds: what its original's metadata said, as importPhotos.ts read it, each left
 * out where it said nothing, and a video's size. It's only what the tooltip shows, and how big a video is: never the
 * coordinates of where it was taken, or when.
 */
export type Sidecar = {
    /** The camera, as its maker names it, once: "NIKON Z 6", from a maker of "NIKON CORPORATION". */
    camera?: string;
    lens?: string;
    /** A scan's film, its maker and name: "Kentmere 400". */
    film?: string;
    /** In millimetres. */
    focalLength?: number;
    fNumber?: number;
    /** In seconds, as ExifTool gives it: "1/250", or "2". */
    exposureTime?: string;
    iso?: number;
    /** The nearest town to where it was taken, with its region and country. */
    place?: string;
    /**
     * A video's width and height, in pixels, which src/mdx-components.tsx lays it out by before it loads, since a
     * bundler imports a video as its URL alone. importPhotos.ts writes them, from the video it files, and
     * checkPhotoStore.ts checks them against it. A photo's sidecar has neither: next/image reads a photo's size itself.
     */
    width?: number;
    height?: number;
};

/**
 * Reads the sidecar of the photo or video with `hash`, from the working directory, the repository's root under
 * `next dev` and `next build`, as logo.tsx reads regulad/brand.
 */
export function readSidecar(hash: string): Sidecar {
    return JSON5.parse<Sidecar>(readFileSync(join(process.cwd(), sidecarPath(hash)), "utf8"));
}

/** The size of the video with `hash`, from its sidecar, which has to give it. */
export function videoSize(sidecar: Sidecar, hash: string): { width: number; height: number } {
    const { width, height } = sidecar;
    if (!width || !height) throw new Error(`The sidecar of the video ${hash} doesn't give its width and height`);
    return { width, height };
}

/**
 * A photo's tooltip, from its sidecar: its camera, lens and film; its exposure; and where it was taken; a line each,
 * leaving out whatever the sidecar doesn't say. Undefined if it says nothing.
 */
export function tooltip({ camera, lens, film, focalLength, fNumber, exposureTime, iso, place }: Sidecar): string | undefined {
    const lines = [
        [camera, lens, film],
        [
            focalLength && `${focalLength} mm`,
            fNumber && `f/${fNumber}`,
            exposureTime && `${exposureTime} s`,
            iso && `ISO ${iso}`,
        ],
        [place],
    ].map((parts) => parts.filter(Boolean).join(", ")).filter(Boolean);
    return lines.length ? lines.join("\n") : undefined;
}
