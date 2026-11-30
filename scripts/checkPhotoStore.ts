/**
 * Checks files in the photo store (src/lib/photoStore.ts; AGENTS.md, "Content") before they're committed. pre-commit
 * runs it on every staged file in src/assets/ (.pre-commit-config.yaml), so it's the one script here that something
 * other than a person runs; by hand, it takes the files to check:
 *
 *     node scripts/checkPhotoStore.ts src/assets/3f/3f….jpg [...]
 *
 * Every file in src/assets/ has to be a photo or a sidecar, named by a hash in the folder of its first two characters.
 * A photo has to carry no metadata but its colour profile and how it decodes (strayTags), and have its sidecar beside
 * it; a sidecar has to parse as JSON5, and have its photo beside it. A photo's name can't be checked against its
 * contents, since it's the hash of its original, which isn't committed.
 */
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import JSON5 from "json5";
import { photoPath, sidecarPath, storeEntry } from "../src/lib/photoStore.ts";
import { exifTool, strayTags } from "./exiftool.ts";

/** The repository's root, which pre-commit gives the files' paths from. */
const ROOT = join(import.meta.dirname, "..");

/** Whether `path`, from the repository's root, exists. */
async function exists(path: string): Promise<boolean> {
    return stat(join(ROOT, path)).then(() => true, () => false);
}

/** What's wrong with `path`, a file in src/assets/ from the repository's root. */
async function problems(exiftool: ReturnType<typeof exifTool>, path: string): Promise<string[]> {
    const entry = storeEntry(path.replaceAll("\\", "/"));
    if (!entry) {
        return ["isn't a photo or a sidecar named by its hash: file photos with scripts/importPhotos.ts"];
    }
    if (entry.kind === "photo") {
        const stray = await strayTags(exiftool, join(ROOT, path));
        return [
            ...(stray.length ? [`carries metadata: ${stray.join(", ")}`] : []),
            ...(await exists(sidecarPath(entry.hash)) ? [] : ["has no sidecar"]),
        ];
    }
    const parses = await readFile(join(ROOT, path), "utf8").then((text) => (JSON5.parse(text), true), () => false);
    return [
        ...(parses ? [] : ["doesn't parse as JSON5"]),
        ...(await exists(photoPath(entry.hash)) ? [] : ["has no photo"]),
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
