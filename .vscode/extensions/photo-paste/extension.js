// @ts-check
/// <reference types="vscode" />
/**
 * The photo-paste extension (AGENTS.md, "The photo-paste extension"): a photo pasted or dropped into MDX is filed in the
 * photo store (src/lib/photoStore.ts) by scripts/importPhotos.ts, and linked where it lands, as `![](@/assets/...)`,
 * with the cursor in its empty alt text. Several make a photo grid, one to a line, and Tab moves between their alt texts.
 *
 * It's plain JavaScript, so that VS Code runs it as it's committed, with no build, and `pnpm run type-check` checks it
 * (`// @ts-check`, with @types/vscode). It follows VS Code's own Markdown paste, which takes only .md files:
 * extensions/markdown-language-features/src/languageFeatures/copyFiles/dropOrPasteResource.ts in microsoft/vscode.
 */
"use strict";

const { execFile } = require("node:child_process");
const { mkdir, mkdtemp, rm, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { basename, join } = require("node:path");
const vscode = require("vscode");

/**
 * The edit's kind, which .vscode/settings.json puts ahead of VS Code's own edits for a file (editor.pasteAs.preferences,
 * editor.dropIntoEditor.preferences), under VS Code's Markdown's own kind for an image's link, `markdown.link.image`.
 */
const KIND = vscode.DocumentDropOrPasteEditKind.Empty.append("markdown", "link", "image", "photoStore");

/** What VS Code's widget for choosing between ways to paste or drop calls the edit. */
const TITLE = "File in the photo store and link";

/**
 * What the providers are asked about: files from outside VS Code, such as Explorer's, files from VS Code's own explorer,
 * which come only as URIs, and an image's bytes, as a browser copies an image.
 */
const MIME_TYPES = ["files", "text/uri-list", "image/*"];

/**
 * What a file's name ends with if it's a picture, which the extension offers to file, leaving anything else to VS Code's
 * own edits. importPhotos.ts decides which it files, and its error says why it won't, which the extension shows.
 */
const PICTURE = /\.(avif|bmp|gif|heic|heif|jpe?g|png|tiff?|webp)$/i;

/**
 * A picture being pasted or dropped: a file of its own, or only its bytes, under the name VS Code gives them.
 *
 * @typedef {{ path: string } | { name: string, bytes: Uint8Array }} Picture
 */

/**
 * The pictures in `dataTransfer`, or undefined if it holds no picture or anything that isn't one. Files come first: VS
 * Code may give a file's bytes as well as its path, and only bytes, with no file, are a picture of their own.
 *
 * @param {import("vscode").DataTransfer} dataTransfer
 * @returns {Promise<Picture[] | undefined>}
 */
async function picturesIn(dataTransfer) {
    /** @type {Set<string>} */
    const paths = new Set();
    /** @type {Picture[]} */
    const bytes = [];
    let other = false;
    for (const [mimeType, item] of dataTransfer) {
        const file = item.asFile();
        if (file?.uri?.scheme === "file") paths.add(file.uri.fsPath);
        else if (file && mimeType.startsWith("image/")) bytes.push({ name: basename(file.name), bytes: await file.data() });
        else if (file) other = true;
    }
    // A list of URIs, separated by CRLF, with comments starting with #, as DataTransfer.get's docs and RFC 2483 give it.
    const uriList = await dataTransfer.get("text/uri-list")?.asString();
    for (const line of uriList?.split("\r\n") ?? []) {
        if (!line || line.startsWith("#")) continue;
        const uri = vscode.Uri.parse(line);
        if (uri.scheme === "file") paths.add(uri.fsPath);
        else other = true;
    }
    if (other || [...paths].some((path) => !PICTURE.test(path))) return undefined;
    /** @type {Picture[]} */
    const pictures = paths.size ? [...paths].map((path) => ({ path })) : bytes;
    return pictures.length ? pictures : undefined;
}

/**
 * Runs scripts/importPhotos.ts with --json on `originals`, by the project's own Node.js from the repository's root,
 * `root`, and gives how content names each photo (`@/assets/...`), in order. An error is the script's own message.
 *
 * @param {string} root
 * @param {string[]} originals
 * @returns {Promise<string[]>}
 */
function importPhotos(root, originals) {
    return new Promise((resolve, reject) => {
        // windowsHide keeps Windows from opening a console window for Node.js, which VS Code, a GUI app, has none of.
        execFile("node", ["scripts/importPhotos.ts", "--json", ...originals], { cwd: root, windowsHide: true },
            (error, stdout, stderr) => {
                if (!error) {
                    resolve(stdout.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line).path));
                    return;
                }
                // Node.js prints an uncaught error as `Error: <message>` under the line that threw it, then its stack.
                const message = /^\w*Error: (.+)$/m.exec(stderr)?.[1];
                reject(new Error(message ?? (stderr.trim() || error.message)));
            });
    });
}

/**
 * Files `pictures` in the store (importPhotos), and gives how content names each. Only bytes are written to a folder of
 * their own in the temporary directory first, under the name VS Code gives them, whose extension importPhotos.ts checks,
 * and deleted after: the store has its copy of the photo then.
 *
 * @param {string} root
 * @param {Picture[]} pictures
 * @returns {Promise<string[]>}
 */
async function filePictures(root, pictures) {
    const folder = await mkdtemp(join(tmpdir(), "photo-paste-"));
    try {
        const originals = await Promise.all(pictures.map(async (picture, index) => {
            if ("path" in picture) return picture.path;
            // A folder for each, since two images copied from a browser may both be called image.png.
            const path = join(folder, String(index), picture.name);
            await mkdir(join(folder, String(index)));
            await writeFile(path, picture.bytes);
            return path;
        }));
        return await importPhotos(root, originals);
    } finally {
        await rm(folder, { recursive: true, force: true });
    }
}

/**
 * The Markdown that links `paths`, one to a line, so that several are a photo grid, with a tab stop in each one's alt
 * text.
 *
 * @param {string[]} paths
 */
function links(paths) {
    const snippet = new vscode.SnippetString();
    paths.forEach((path, index) => {
        if (index) snippet.appendText("\n");
        snippet.appendText("![").appendTabstop().appendText(`](${path})`);
    });
    return snippet;
}

/**
 * Files what's pasted or dropped into `document`, if it's all pictures, and gives the Markdown that links them; or
 * undefined, which leaves the paste or drop to VS Code's own edits.
 *
 * @param {import("vscode").TextDocument} document
 * @param {import("vscode").DataTransfer} dataTransfer
 * @param {import("vscode").CancellationToken} token
 */
async function linkPictures(document, dataTransfer, token) {
    const root = vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath;
    if (!root) return undefined;
    const pictures = await picturesIn(dataTransfer);
    if (!pictures || token.isCancellationRequested) return undefined;
    try {
        // A canceled paste still lets the import finish, rather than killing it: importPhotos.ts stopped partway can
        // leave a photo's copy in the store before it's stripped.
        const paths = await filePictures(root, pictures);
        return token.isCancellationRequested ? undefined : links(paths);
    } catch (error) {
        void vscode.window.showErrorMessage(`The photo store didn't take it: ${error instanceof Error ? error.message : error}`);
        return undefined;
    }
}

/** @param {import("vscode").ExtensionContext} context */
function activate(context) {
    const selector = { language: "mdx" };
    context.subscriptions.push(
        vscode.languages.registerDocumentPasteEditProvider(selector, {
            async provideDocumentPasteEdits(document, _ranges, dataTransfer, _context, token) {
                const snippet = await linkPictures(document, dataTransfer, token);
                return snippet && [new vscode.DocumentPasteEdit(snippet, TITLE, KIND)];
            },
        }, { providedPasteEditKinds: [KIND], pasteMimeTypes: MIME_TYPES }),
        vscode.languages.registerDocumentDropEditProvider(selector, {
            async provideDocumentDropEdits(document, _position, dataTransfer, token) {
                const snippet = await linkPictures(document, dataTransfer, token);
                return snippet && new vscode.DocumentDropEdit(snippet, TITLE, KIND);
            },
        }, { providedDropEditKinds: [KIND], dropMimeTypes: MIME_TYPES }),
    );
}

module.exports = { activate };
