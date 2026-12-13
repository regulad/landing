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
 * GIMP 3 draws them, in batch mode, all in one run, by a Script-Fu program (exportScm): the program GIMP names, or on
 * Vercel's build, which has no GIMP, GIMP's AppImage (APPIMAGE), or else GIMP_DEFAULT from PATH. Nothing in Node.js
 * draws an XCF as GIMP does (AGENTS.md, "GIMP's files"). sharp writes every PNG from GIMP's pixels, without GIMP's
 * metadata, whose Exif and tIME would make each run's bytes differ.
 *
 * `pnpm build` runs it before `next build`, so that a build has the PNGs its pages import.
 */
import { type SpawnOptions, spawn } from "node:child_process";
import { createHash } from "node:crypto";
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

/**
 * GIMP's AppImage for x86-64 Linux, which Vercel's build runs: GIMP 3.2.8, the version the Microsoft Store's package
 * (3.2.80.0) gives Parker, so that a build exports what he sees. Its SHA-256 is the one gimp.org/downloads publishes
 * (checked 2026-12-13). On Amazon Linux 2023, which Vercel's build image is based on, it exported
 * gimp/dl30rock.xcf to the pixel as the Store's GIMP does on Windows (2026-12-13).
 */
const APPIMAGE = {
    url: "https://download.gimp.org/gimp/v3.2/linux/GIMP-3.2.8-x86_64.AppImage",
    sha256: "8b43dc23e58a1b66ace9dd6d4d5f7e8532f3398e6109f95a1ec0b6ad036aa250",
} as const;

/** Where the AppImage is kept between builds: in Next.js's build cache, which Vercel restores before each. */
const APPIMAGE_CACHE = join(ROOT, ".next", "cache", "gimp");

/**
 * The first line of a Git LFS pointer, which a checkout without Git LFS has in place of each of GIMP's files
 * (`git-lfs/git-lfs`'s `docs/spec.md`).
 */
const LFS_POINTER = "version https://git-lfs.github.com/spec/v1";

/** The canvas of gimp/thumbnail-and-opengraph_TEMPLATE.xcf, on which a page's thumbnails are drawn. */
const THUMBNAIL_CANVAS = { width: 4126, height: 2160 } as const;

/** A YouTube thumbnail, 16:9 at 4K, cropped from the middle of THUMBNAIL_CANVAS, whose template blacks out the rest. */
const YOUTUBE_SIZE = { width: 3840, height: 2160 } as const;

/** How long a file has to go unchanged, in milliseconds, before --watch exports it, so that a save is exported once. */
const SETTLE_MS = 300;

/** `text` as a Scheme string literal. */
const scmString = (text: string) => `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

/** What a PNG's name ends in where GIMP writes why it couldn't export it, beside where it would have been. */
const ERROR_SUFFIX = ".error";

/**
 * What GIMP runs, in its Script-Fu interpreter: it exports each XCF of `files` to its PNG, and goes on past one it
 * can't, writing why to the PNG's name and ERROR_SUFFIX instead. Script-Fu passes an error to `*error-hook*`, whose
 * own, `throw`, hands it to `catch`. Script-Fu rather than Python, since the AppImage's Python plug-in doesn't start on
 * Amazon Linux 2023 (AGENTS.md, "GIMP's files").
 */
const exportScm = (files: readonly (readonly [xcf: string, png: string])[]) => `
(define (export-xcf xcf png)
  (let* ((image (car (gimp-file-load RUN-NONINTERACTIVE xcf)))
         ; Merged to the canvas, since an export takes the image's layer as it is, at its own size.
         (layer (car (gimp-image-merge-visible-layers image CLIP-TO-IMAGE))))
    (gimp-layer-resize-to-image-size layer)
    (gimp-file-save RUN-NONINTERACTIVE image png -1)
    (gimp-image-delete image)))
(define (try-export xcf png)
  (let ((hook *error-hook*))
    (set! *error-hook*
      (lambda (message . irritants)
        (set! *error-hook* hook)
        (call-with-output-file (string-append png "${ERROR_SUFFIX}")
          (lambda (port)
            (display message port)
            (for-each (lambda (irritant) (display " " port) (write irritant port)) irritants)))
        (apply hook message irritants)))
    (catch #f (export-xcf xcf png))
    (set! *error-hook* hook)))
(for-each
  (lambda (job) (apply try-export job))
  '(${files.map(([xcf, png]) => `(${scmString(xcf)} ${scmString(png)})`).join(" ")}))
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

/** Runs `command` to its end, and throws if it fails. */
async function run(command: string, args: readonly string[], options: SpawnOptions): Promise<void> {
    const child = spawn(command, args, options);
    const [code] = await Promise.race([once(child, "close"), once(child, "error").then(([error]) => { throw error; })]);
    if (code !== 0) throw new Error(`${basename(command)} exited with ${code}`);
}

/**
 * GIMP's AppImage, extracted in `scratch`, as its batch mode needs it to be: its AppRun, which runs GIMP with the
 * AppImage's own libraries. The AppImage is fetched once, checked against its SHA-256, and kept in APPIMAGE_CACHE.
 */
async function appImageGimp(scratch: string): Promise<string> {
    const file = join(APPIMAGE_CACHE, basename(new URL(APPIMAGE.url).pathname));
    const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
    const cached = await readFile(file).catch(() => undefined);
    if (!cached || sha256(cached) !== APPIMAGE.sha256) {
        console.log(`fetching ${APPIMAGE.url}`);
        const response = await fetch(APPIMAGE.url);
        if (!response.ok) throw new Error(`fetching ${APPIMAGE.url}: ${response.status} ${response.statusText}`);
        const bytes = Buffer.from(await response.arrayBuffer());
        if (sha256(bytes) !== APPIMAGE.sha256) throw new Error(`${APPIMAGE.url} has SHA-256 ${sha256(bytes)}, not ${APPIMAGE.sha256}`);
        // Any other version's AppImage goes, so the cache keeps only this one.
        await rm(APPIMAGE_CACHE, { recursive: true, force: true });
        await mkdir(APPIMAGE_CACHE, { recursive: true });
        await writeFile(file, bytes, { mode: 0o755 });
    }
    await run(file, ["--appimage-extract"], { cwd: scratch, stdio: "ignore" });
    return join(scratch, "squashfs-root", "AppRun");
}

/** Has GIMP export each XCF to its PNG, all in one run, and throws what it couldn't export. */
async function exportWithGimp(files: readonly (readonly [xcf: string, png: string])[], scratch: string): Promise<void> {
    const pointers: string[] = [];
    for (const [xcf] of files) {
        if ((await stat(xcf)).size < 1024 && (await readFile(xcf, "utf-8")).startsWith(LFS_POINTER)) pointers.push(xcf);
    }
    if (pointers.length) {
        throw new Error(pointers.map((xcf) => `${relative(ROOT, xcf)} is a Git LFS pointer, not the file: Git LFS has to fetch it`).join("\n"));
    }
    const script = join(scratch, "export.scm");
    await writeFile(script, exportScm(files));
    // Vercel's build sets VERCEL to 1.
    const gimp = process.env.GIMP ?? (process.env.VERCEL ? await appImageGimp(scratch) : GIMP_DEFAULT);
    // GIMP exits with 64 when its batch raises (the Microsoft Store's GIMP, package 3.2.80.0, 2026-12-07), which
    // exportScm doesn't for a file it can't export, but leaves its PNG unwritten.
    await run(gimp, [
        "--no-interface",
        "--new-instance",
        "--batch-interpreter=plug-in-script-fu-eval",
        "--batch",
        `(load ${scmString(script)})`,
        "--quit",
    ], { stdio: "inherit" });
    const failed: string[] = [];
    for (const [xcf, png] of files) {
        if (await stat(png).then(() => true, () => false)) continue;
        const why = await readFile(`${png}${ERROR_SUFFIX}`, "utf-8").catch(() => "GIMP didn't export it");
        failed.push(`${relative(ROOT, xcf)}: ${why.trim()}`);
    }
    if (failed.length) throw new Error(failed.join("\n"));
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
