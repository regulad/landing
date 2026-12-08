// What the photo store's scripts share of FFmpeg, for its videos: ffprobe's reading of a file, and a run of ffmpeg.
// Both come from the machine's PATH, as Parker's machines have them.

import { execFile } from "node:child_process";

/** A stream, as ffprobe's `-show_streams` gives it, with what the scripts read of it. */
export type ProbedStream = {
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
    pix_fmt?: string;
    color_range?: string;
    color_space?: string;
    color_transfer?: string;
    color_primaries?: string;
    sample_aspect_ratio?: string;
};

/** A file, as ffprobe's `-show_streams -show_format` gives it, with what the scripts read of it. */
export type Probe = {
    streams: ProbedStream[];
    format: { format_name?: string; duration?: string };
};

/** Runs `program` with `args`, and gives what it prints; an error is its own message. */
function run(program: string, args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
        execFile(program, args, { maxBuffer: 64 * 1024 * 1024, encoding: "utf8" }, (error, stdout, stderr) => {
            if (error) reject(new Error(`${program} failed: ${stderr.trim() || error.message}`));
            else resolve(stdout);
        });
    });
}

/** Runs `program` with `args`, and gives what it prints as bytes, such as a frame ffmpeg writes to stdout. */
function runForBytes(program: string, args: string[]): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        execFile(program, args, { maxBuffer: 256 * 1024 * 1024, encoding: "buffer" }, (error, stdout, stderr) => {
            if (error) reject(new Error(`${program} failed: ${stderr.toString("utf8").trim() || error.message}`));
            else resolve(stdout);
        });
    });
}

/** `path`'s streams and format, as ffprobe reads them. */
export async function probe(path: string): Promise<Probe> {
    return JSON.parse(await run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", path])) as Probe;
}

/** Runs ffmpeg with `args`, after its own options that keep it quiet but for errors. */
export async function ffmpeg(args: string[]): Promise<void> {
    await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostats", "-y", ...args]);
}

/**
 * The frame of `video`, a video in the store, at `seconds`, as a PNG in sRGB at full range, which is how a browser
 * draws it: the store's videos are BT.709 at limited range (importPhotos.ts), which this converts from as their tags
 * say, rather than by FFmpeg's guess for a conversion to RGB.
 */
export function frameAt(video: string, seconds: number): Promise<Buffer> {
    return runForBytes("ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-ss", seconds.toFixed(3), "-i", video, "-frames:v", "1",
        "-vf", "scale=in_color_matrix=bt709:in_range=tv:out_range=pc,format=rgb24",
        "-f", "image2pipe", "-c:v", "png", "-",
    ]);
}

/** `probe`'s video streams. */
export function videoStreams({ streams }: Probe): ProbedStream[] {
    return streams.filter((stream) => stream.codec_type === "video");
}
