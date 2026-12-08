/**
 * Writes alt text for photos and videos in the store (src/lib/photoStore.ts) with Claude, from each picture and the MDX
 * page it's on, and prints the Markdown that links each with it:
 *
 *     node scripts/altText.ts [--json] photo ... < page.mdx
 *
 * Each photo or video is named as content names it, `@/assets/3f/3f....jpg`, and the page, on stdin, is MDX that links
 * it, with or without alt text. With --json, it prints a line of JSON for each instead, `{ path, alt }`, for the
 * photo-paste extension (.vscode/extensions/photo-paste/), which runs it on the photos and videos it files, with the
 * page as it reads once their links are in it.
 *
 * Claude (MODEL) is sent the page and the photo, or VIDEO_FRAMES frames of the video, which FFmpeg, on the PATH, takes
 * from it, each drawn as a JPEG at most PICTURE_EDGE pixels on its long edge, which sharp writes without the photo's
 * metadata. The Anthropic SDK finds its own credentials: the profile `ant auth login` signs in to, or
 * ANTHROPIC_API_KEY.
 */
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { filedPhotoPath, storeEntry } from "../src/lib/photoStore.ts";
import { frameAt, probe } from "./ffmpeg.ts";

/** The repository's root, which the store's paths are from. */
const ROOT = join(import.meta.dirname, "..");

/** The model that writes the alt text (Parker, 2026-12-06). */
const MODEL = "claude-opus-5-5";

/**
 * How long a picture is on its long edge, at most, in pixels, as Claude is sent it: the standard resolution tier's
 * limit, where Opus 5.5's high-resolution tier reads 2,576 at up to three times the tokens, which alt text doesn't
 * need (Anthropic's vision docs, "Resolution and token cost", read 2026-12-06).
 */
const PICTURE_EDGE = 1568;

/**
 * What the model may spend on its thinking and its answer together. Opus 5.5 always thinks, and its thinking counts
 * toward max_tokens; at `low` effort it's short, and the answer is a sentence or two.
 */
const MAX_TOKENS = 8000;

/** How many frames of a video Claude is sent, spread evenly over it, so that it sees what changes in the clip. */
const VIDEO_FRAMES = 3;

/** What the model is told its job is. */
const SYSTEM = `You write the alt text for a photo, or a short video, on a page of a personal website. The user sends \
the photo, or frames of the video in order, the page's MDX source, and the photo's or video's path, by which the page \
links it as a Markdown image. A video plays muted and loops, as a GIF does: describe what it shows, and what changes \
over it if that matters on the page.

Write alt text that tells a reader who can't see the photo what it shows that matters on this page: its subject, and \
whatever in it the text around it refers to or relies on. Don't repeat what the text around it already says, and \
don't describe the photo's style or quality unless the page is about them.

Write one sentence, two at most, in plain American English, under 150 characters where you can. Don't begin with \
"Photo of," "Image of" or the like. Don't name a person unless the page does. Reply with the alt text alone: no \
quotation marks, no Markdown, and nothing before or after it.

A tag in backticks at the start of an image's alt text, such as \`class:sizeSmall\`, sets how big the page draws the \
image, and isn't part of its alt text: leave it out of yours.`;

/**
 * `photo`, a path or an image's bytes, as Claude is sent it: its first frame, upright, as a base64 JPEG at most
 * PICTURE_EDGE on its long edge.
 */
async function picture(photo: string | Buffer): Promise<string> {
    const jpeg = await sharp(photo)
        .rotate()
        .resize({ width: PICTURE_EDGE, height: PICTURE_EDGE, fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 85 })
        .toBuffer();
    return jpeg.toString("base64");
}

/** VIDEO_FRAMES frames of `video`, in order, each in the middle of its share of the video, as Claude is sent them. */
async function frames(video: string): Promise<string[]> {
    const duration = Number((await probe(video)).format.duration);
    if (!(duration > 0)) throw new Error(`FFmpeg can't read how long ${video} is`);
    return Promise.all(Array.from({ length: VIDEO_FRAMES }, async (_, index) => {
        return picture(await frameAt(video, ((index + 0.5) * duration) / VIDEO_FRAMES));
    }));
}

/**
 * `alt` as a Markdown image's alt text in MDX: on one line, with a backslash before each character that would start
 * Markdown, an MDX expression or JSX there.
 */
function escapeAlt(alt: string): string {
    return alt.replace(/\s+/g, " ").trim().replace(/[\\[\]{}<>*_`]/g, "\\$&");
}

/** The alt text Claude writes for the photo or video at `path`, as content names it, on `page`. */
async function altText(client: Anthropic, page: string, path: string): Promise<string> {
    const entry = storeEntry(path);
    const file = entry?.kind === "photo" || entry?.kind === "video" ? filedPhotoPath(ROOT, entry.hash) : undefined;
    if (!entry || !file) throw new Error(`${path} isn't a photo or a video in the store`);
    if (!page.includes(`](${path}`)) throw new Error(`the page doesn't link ${path}`);

    const video = entry.kind === "video";
    const images = video ? await frames(join(ROOT, file)) : [await picture(join(ROOT, file))];
    const what = video
        ? `These are ${VIDEO_FRAMES} frames, in order, from the video at \`${path}\``
        : `The photo is the image at \`${path}\``;
    const response = await client.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        // Opus 5.5 can't be told not to think: `low` keeps it short, so the alt text comes in seconds.
        output_config: { effort: "low" },
        system: SYSTEM,
        messages: [{
            role: "user",
            content: [
                ...images.map((data) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data } })),
                { type: "text", text: `${what} on this page:\n\n<page>\n${page}\n</page>` },
            ],
        }],
    });
    const alt = escapeAlt(response.content.map((block) => block.type === "text" ? block.text : "").join(""));
    if (!alt) throw new Error(`Claude wrote no alt text for ${path} (${response.stop_reason ?? "no stop reason"})`);
    return alt;
}

const { values: { json }, positionals: paths } = parseArgs({
    allowPositionals: true,
    options: { json: { type: "boolean", default: false } },
});
const page = await text(process.stdin);
const client = new Anthropic();
const alts = await Promise.all(paths.map((path) => altText(client, page, path)));
paths.forEach((path, index) => {
    console.log(json ? JSON.stringify({ path, alt: alts[index] }) : `![${alts[index]}](${path})`);
});
