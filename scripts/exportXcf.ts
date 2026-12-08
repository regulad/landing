/**
 * Exports the GIMP files in gimp/ to PNGs in gimp/dist/, which is gitignored, and which a page imports by the `@gimp/`
 * alias (tsconfig.json):
 *
 *     node scripts/exportXcf.ts [--watch]
 *
 * Each gimp/<name>.xcf but a template, whose name ends in TEMPLATE_SUFFIX, is drawn as GIMP shows it, its visible
 * layers merged, and written as <name>.png at its own size. One drawn on the thumbnail template's canvas
 * (THUMBNAIL_CANVAS) gets two more: <name>.og.png, an OpenGraph image (OG_SIZE), and <name>.yt.png, a YouTube
 * thumbnail cropped from its middle (YOUTUBE_SIZE) (Parker, 2026-12-07). A PNG in gimp/dist/ that no file there gives is deleted.
 *
 * With --watch, as `pnpm dev` runs it beside `next dev`, it exports every file as it starts, and then each file again as
 * it's saved, and deletes a deleted file's PNGs. A file it can't export is logged rather than ending it, since pnpm
 * would stop `next dev` with it.
 *
 * GIMP 3 draws them, in batch mode, all in one run: the program GIMP names, or GIMP_DEFAULT from PATH. Nothing in
 * Node.js draws an XCF as GIMP does (AGENTS.md, "GIMP's files"). sharp writes every PNG from GIMP's pixels, without
 * GIMP's metadata, whose Exif and tIME would make each run's bytes differ.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { watch } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import sharp, { type Sharp } from "sharp";
import { OG_SIZE } from "../src/lib/og/viewport.ts";

/** The repository's root. */
const ROOT = join(import.meta.dirname, "..");

/** Where GIMP's files are. */
const SOURCES = join(ROOT, "gimp");

/** Where their PNGs go, which `@gimp/` names (tsconfig.json). */
const DIST = join(SOURCES, "dist");

/** What a template's name ends in, before .xcf: a file to start others from, which isn't exported. */
const TEMPLATE_SUFFIX = "_TEMPLATE";

/**
 * GIMP, as it's on PATH where GIMP_DEFAULT isn't set: on Windows, the alias the Microsoft Store's package gives it,
 * gimp-3. That package's gimp-console-3.exe can't be run by its path, which Windows refuses ("Access is denied")
 * to anything outside the package, but gimp-3 runs without a window with --no-interface.
 */
const GIMP_DEFAULT = process.platform === "win32" ? "gimp-3" : "gimp";

/** The canvas of gimp/thumbnail-and-opengraph_TEMPLATE.xcf, on which a page's thumbnails are drawn. */
const THUMBNAIL_CANVAS = { width: 4126, height: 2160 } as const;

/** A YouTube thumbnail, 16:9 at 4K, cropped from the middle of THUMBNAIL_CANVAS, whose template blacks out the rest. */
const YOUTUBE_SIZE = { width: 3840, height: 2160 } as const;

/** How long a file has to go unchanged, in milliseconds, before --watch exports it, so that a save is exported once. */
const SETTLE_MS = 300;

/**
 * What GIMP runs, in its python-fu-eval interpreter, which has Gimp and Gio imported: it exports each of JOB's
 * XCFs to its PNG, and writes what failed, by XCF, to JOB's report. JOB is put before it.
 */
const EXPORT_PY = `
import json

errors = {}
for xcf, png in JOB["files"]:
    try:
        image = Gimp.file_load(Gimp.RunMode.NONINTERACTIVE, Gio.File.new_for_path(xcf))
        if image is None:
            raise Exception("GIMP couldn't open it")
        # Merged to the canvas, since an export takes the image's layer as it is, at its own size.
        image.merge_visible_layers(Gimp.MergeType.CLIP_TO_IMAGE).resize_to_image_size()
        Gimp.file_save(Gimp.RunMode.NONINTERACTIVE, image, Gio.File.new_for_path(png), None)
        image.delete()
    except Exception as error:
        errors[xcf] = str(error) or repr(error)
with open(JOB["report"], "w", encoding="utf-8") as report:
    json.dump(errors, report)
`;

/** The file at `name` in gimp/: its XCF. */
const sourcePath = (name: string) => join(SOURCES, `${name}.xcf`);

/** The PNGs that a file `name` may export, by their names in gimp/dist/: itself, and if it's a thumbnail, its two. */
const pngNames = (name: string): [full: string, og: string, yt: string] => [`${name}.png`, `${name}.og.png`, `${name}.yt.png`];

/** The name of the file `file` in gimp/ is, if it's one that's exported: an XCF, but a template. */
function exportedName(file: string): string | undefined {
    if (extname(file).toLowerCase() !== ".xcf") return undefined;
    const name = basename(file, extname(file));
    return name.endsWith(TEMPLATE_SUFFIX) ? undefined : name;
}

/** The names of the files in gimp/ that are exported. */
async function sourceNames(): Promise<string[]> {
    return (await readdir(SOURCES, { withFileTypes: true }))
        .flatMap((entry) => (entry.isFile() && exportedName(entry.name)) || []);
}

/** Has GIMP export each XCF to its PNG, all in one run, and throws what it couldn't export. */
async function exportWithGimp(files: readonly (readonly [xcf: string, png: string])[], scratch: string): Promise<void> {
    const report = join(scratch, "report.json");
    const script = join(scratch, "export.py");
    // A JSON string is a Python string literal too.
    await writeFile(script, `JOB = json.loads(${JSON.stringify(JSON.stringify({ files, report }))})\n${EXPORT_PY}`);
    const gimp = spawn(process.env.GIMP ?? GIMP_DEFAULT, [
        "--no-interface",
        "--new-instance",
        "--batch-interpreter=python-fu-eval",
        "--batch",
        `import json; exec(open(${JSON.stringify(script)}, encoding="utf-8").read())`,
        "--quit",
    ], { stdio: "inherit" });
    const [code] = await Promise.race([once(gimp, "close"), once(gimp, "error").then(([error]) => { throw error; })]);
    // GIMP exits with 64 when its batch raises (the Microsoft Store's GIMP, package 3.2.80.0, 2026-12-07), which
    // EXPORT_PY doesn't for a file it can't export, but reports.
    if (code !== 0) throw new Error(`GIMP exited with ${code}`);
    const errors: Record<string, string> = JSON.parse(await readFile(report, "utf-8"));
    const failed = Object.entries(errors);
    if (failed.length) throw new Error(failed.map(([xcf, error]) => `${relative(ROOT, xcf)}: ${error}`).join("\n"));
}

/** Deletes the PNG `file` from gimp/dist/, if it's there, and says so. */
async function deletePng(file: string): Promise<void> {
    const path = join(DIST, file);
    if (await stat(path).then(() => true, () => false)) {
        await rm(path);
        console.log(`deleted ${relative(ROOT, path)}`);
    }
}

/** Exports the files `names` in gimp/ to their PNGs, and deletes those of their PNGs they no longer give. */
async function exportNames(names: readonly string[]): Promise<void> {
    if (!names.length) return;
    const scratch = await mkdtemp(join(tmpdir(), "exportXcf-"));
    try {
        const exported = (name: string) => join(scratch, `${name}.png`);
        await exportWithGimp(names.map((name) => [sourcePath(name), exported(name)]), scratch);
        for (const name of names) {
            const [full, og, yt] = pngNames(name);
            const png = await readFile(exported(name));
            const { width, height } = await sharp(png).metadata();
            const outputs: [string, Sharp][] = [[full, sharp(png)]];
            if (width === THUMBNAIL_CANVAS.width && height === THUMBNAIL_CANVAS.height) {
                outputs.push(
                    // The canvas is a hair wider than OG_SIZE's shape, so this crops a sliver from each side, about 6 of
                    // the canvas's pixels, inside the part YOUTUBE_SIZE leaves out, rather than squashing it.
                    [og, sharp(png).resize({ ...OG_SIZE, fit: "cover" })],
                    [yt, sharp(png).extract({ left: (width - YOUTUBE_SIZE.width) / 2, top: (height - YOUTUBE_SIZE.height) / 2, ...YOUTUBE_SIZE })],
                );
            }
            for (const [file, image] of outputs) {
                const path = join(DIST, file);
                await writeFile(path, await image.png().toBuffer());
                console.log(`exported ${relative(ROOT, path)}`);
            }
            for (const file of pngNames(name)) if (!outputs.some(([written]) => written === file)) await deletePng(file);
        }
    } finally {
        await rm(scratch, { recursive: true, force: true });
    }
}

/** Deletes the PNGs in gimp/dist/ that none of the files `names` gives. */
async function prune(names: readonly string[]): Promise<void> {
    const given = new Set(names.flatMap(pngNames));
    for (const file of await readdir(DIST)) {
        if (extname(file).toLowerCase() === ".png" && !given.has(file)) await deletePng(file);
    }
}

/** Whether the file `name` in gimp/ is newer than its PNG, or has none. */
async function isStale(name: string): Promise<boolean> {
    const png = await stat(join(DIST, pngNames(name)[0])).catch(() => undefined);
    return !png || png.mtimeMs < (await stat(sourcePath(name))).mtimeMs;
}

/** Logs what couldn't be exported, for --watch, which goes on. */
function logFailure(error: unknown): void {
    console.error(error instanceof Error ? error.message : error);
}

/**
 * Brings the PNGs of the files `names` in gimp/ up to date, after they were saved or deleted, logging what it can't
 * export rather than throwing it. A file whose PNG is newer is left as it is, since a save can be reported more than
 * once.
 */
async function update(names: readonly string[]): Promise<void> {
    const stale: string[] = [];
    for (const name of names) {
        if (!(await stat(sourcePath(name)).then(() => true, () => false))) {
            for (const file of pngNames(name)) await deletePng(file);
        } else if (await isStale(name)) {
            stale.push(name);
        }
    }
    await exportNames(stale).catch(logFailure);
}

// Not strict, since `pnpm dev` hands the arguments it's given, such as next dev's --port, to each script it runs.
const { values: { watch: watching } } = parseArgs({ options: { watch: { type: "boolean", default: false } }, strict: false });

await mkdir(DIST, { recursive: true });
const names = await sourceNames();
await prune(names);
if (!watching) {
    await exportNames(names);
} else {
    // Every file, rather than those newer than their PNGs, since a PNG's time can't tell that the export itself has
    // changed (Parker, 2026-12-07). What's saved meanwhile waits for it.
    let updating = exportNames(names).catch(logFailure);
    const changed = new Set<string>();
    let settling: NodeJS.Timeout | undefined;
    watch(SOURCES, (_event, file) => {
        const name = file && exportedName(file);
        if (!name) return;
        changed.add(name);
        clearTimeout(settling);
        settling = setTimeout(() => {
            const settled = [...changed];
            changed.clear();
            updating = updating.then(() => update(settled));
        }, SETTLE_MS);
    });
    console.log(`watching ${relative(ROOT, SOURCES)}`);
}
