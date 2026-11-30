// The photo store: the site's photos, in src/assets/, which content and pages import by the `@/` alias. Each is a JPEG
// named by the SHA-256 of its original's bytes, in a folder named by the hash's first two characters, and stripped of
// all metadata but its colour profile, with a JSON5 sidecar beside it holding what its tooltip shows (AGENTS.md,
// "Content"). scripts/importPhotos.ts files a photo in it, scripts/checkPhotoStore.ts checks it before a commit, and
// src/mdx-components.tsx draws each photo's tooltip from its sidecar. Node.js runs the scripts and rehypePhotoStore.ts
// as they are, so this imports nothing Node.js can't load by itself.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import JSON5 from "json5";

/** The store's folder in src/, and so under the `@/` alias. */
const STORE_FOLDER = "assets";

/**
 * A path in the store, from the repository's root (`src/`) or by the `@/` alias, as content names a photo: the folder
 * of a hash's first two characters, then the hash and `jpg` for the photo or `json5` for its sidecar.
 */
const STORE_PATH = new RegExp(String.raw`^(?:src|@)/${STORE_FOLDER}/([0-9a-f]{2})/(\1[0-9a-f]{62})\.(jpg|json5)$`);

/** A file in the store: a photo or its sidecar, and the photo's hash. */
export type StoreEntry = { hash: string; kind: "photo" | "sidecar" };

/** What `path`, from the repository's root or by the `@/` alias, names in the store, or undefined if it's not in it. */
export function storeEntry(path: string): StoreEntry | undefined {
    const match = STORE_PATH.exec(path);
    return match ? { hash: match[2], kind: match[3] === "jpg" ? "photo" : "sidecar" } : undefined;
}

/** The path of the photo with `hash`, from the repository's root. */
export function photoPath(hash: string): string {
    return `src/${STORE_FOLDER}/${hash.slice(0, 2)}/${hash}.jpg`;
}

/** The path of the sidecar of the photo with `hash`, from the repository's root. */
export function sidecarPath(hash: string): string {
    return `src/${STORE_FOLDER}/${hash.slice(0, 2)}/${hash}.json5`;
}

/** How content and pages name the photo with `hash`, by the `@/` alias: `![alt](@/assets/3f/3f….jpg)` in Markdown. */
export function contentPath(hash: string): string {
    return `@/${STORE_FOLDER}/${hash.slice(0, 2)}/${hash}.jpg`;
}

/**
 * What a photo's sidecar holds: what its original's metadata said, as importPhotos.ts read it, each left out where it
 * said nothing. It's only what the tooltip shows: never the photo's coordinates or when it was taken.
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
};

/**
 * Reads the sidecar of the photo with `hash`, from the working directory, the repository's root under `next dev` and
 * `next build`, as logo.tsx reads regulad/brand.
 */
export function readSidecar(hash: string): Sidecar {
    return JSON5.parse<Sidecar>(readFileSync(join(process.cwd(), sidecarPath(hash)), "utf8"));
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
