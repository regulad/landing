/**
 * Writes src/app/(play)/xpCursors.css: Windows XP's default cursors as values for CSS's `cursor`, each image inlined
 * as a PNG `data:` URI, for the play side. It's run by hand, once, and nothing runs it for the build:
 *
 *     node scripts/xpCursors.ts path/to/user32.dll
 *
 * The cursors are the "Windows Default" scheme, built into XP SP3's user32.dll (5.1.2600.5512). That file is
 * `I386/USER32.DL_` on en_windows_xp_professional_with_service_pack_3_x86_cd_vl_x14-73974.iso, SHA-1
 * 66ac289ae27724c5ae17139227cbe78c01eefe40, the hash Microsoft listed for that MSDN/TechNet image (archive.org's item
 * WinXPProSP3x86 serves a copy that matches). It's a cabinet: `expand.exe -r USER32.DL_ .` expands it on Windows, and
 * `cabextract USER32.DL_` elsewhere. The script refuses any other user32.dll (USER32_SHA256).
 *
 * Each keyword gets the cursor Chromium draws for it on Windows: GetCursorId, in ui/base/win/win_cursor_factory.cc
 * (chromium/chromium@77bba5f35689ac5a48da0955c631a9756a10c792), which Blink reaches with all-scroll as move. Chromium
 * draws the keywords not here from cursors of its own, not Windows'.
 *
 * The resource walk and the cursor decoding are here rather than a library's: decode-ico, npm's cursor decoder, makes
 * a cursor's screen-invert pixels transparent, and XP's I-beam and crosshair are made of nothing else. No image format
 * can invert the screen, so they're black, as XP shows them over white, and white in dark mode.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

/** SHA-256 of user32.dll 5.1.2600.5512 as expanded from the CD above. */
const USER32_SHA256 = "acd0ae7b4d5f871e148276c6cc4ae3a216e33f67fc78d827c16986e1f945438c";

const OUT = fileURLToPath(new URL("../src/app/(play)/xpCursors.css", import.meta.url));

/**
 * Where the properties are set: the document while a play page is in it, so they reach every element of that page
 * and none of the work side's, where a rule that falls back from one (`var(--xp-cursor-wait, wait)`) gets the
 * device's cursor.
 */
const SCOPE = ":root:has(#htmlSurrogate)";

/** The keywords, each with user32.dll's cursor group for the IDC_* cursor Chromium maps it to. */
const CURSORS: readonly { keyword: string; group: number; idc: string; alsoFor: readonly string[] }[] = [
    { keyword: "default", group: 100, idc: "IDC_ARROW", alsoFor: ["context-menu"] },
    { keyword: "pointer", group: 114, idc: "IDC_HAND", alsoFor: [] },
    { keyword: "text", group: 101, idc: "IDC_IBEAM", alsoFor: [] },
    { keyword: "wait", group: 102, idc: "IDC_WAIT", alsoFor: [] },
    { keyword: "progress", group: 111, idc: "IDC_APPSTARTING", alsoFor: [] },
    { keyword: "help", group: 112, idc: "IDC_HELP", alsoFor: [] },
    { keyword: "crosshair", group: 103, idc: "IDC_CROSS", alsoFor: [] },
    { keyword: "not-allowed", group: 110, idc: "IDC_NO", alsoFor: ["no-drop"] },
    { keyword: "move", group: 109, idc: "IDC_SIZEALL", alsoFor: ["all-scroll"] },
    { keyword: "ew-resize", group: 107, idc: "IDC_SIZEWE", alsoFor: ["e-resize", "w-resize"] },
    { keyword: "ns-resize", group: 108, idc: "IDC_SIZENS", alsoFor: ["n-resize", "s-resize"] },
    { keyword: "nesw-resize", group: 106, idc: "IDC_SIZENESW", alsoFor: ["ne-resize", "sw-resize"] },
    { keyword: "nwse-resize", group: 105, idc: "IDC_SIZENWSE", alsoFor: ["nw-resize", "se-resize"] },
];

const RT_CURSOR = 1;
const RT_GROUP_CURSOR = 12;

/** A PE file's resources, by type and ID, each in its first language. Named entries are skipped. */
function resources(pe: Buffer): Map<number, Map<number, Buffer>> {
    const header = pe.readUInt32LE(0x3c);
    if (pe.toString("latin1", header, header + 4) !== "PE\0\0") throw new Error("not a PE file");
    const sectionCount = pe.readUInt16LE(header + 6);
    const optional = header + 24;
    const sectionTable = optional + pe.readUInt16LE(header + 20);
    const dataDirectories = optional + (pe.readUInt16LE(optional) === 0x10b ? 96 : 112);
    const fileOffset = (rva: number): number => {
        for (let i = 0; i < sectionCount; i++) {
            const section = sectionTable + 40 * i;
            const start = pe.readUInt32LE(section + 12);
            const size = Math.max(pe.readUInt32LE(section + 8), pe.readUInt32LE(section + 16));
            if (rva >= start && rva < start + size) return rva - start + pe.readUInt32LE(section + 20);
        }
        throw new Error(`RVA ${rva} is in no section`);
    };
    const root = fileOffset(pe.readUInt32LE(dataDirectories + 2 * 8));
    const SUBDIRECTORY = 0x80000000;
    const entries = (directory: number): [number, number][] => {
        const count = pe.readUInt16LE(root + directory + 12) + pe.readUInt16LE(root + directory + 14);
        return Array.from({ length: count }, (_, i) => [
            pe.readUInt32LE(root + directory + 16 + 8 * i),
            pe.readUInt32LE(root + directory + 20 + 8 * i),
        ]);
    };
    const byType = new Map<number, Map<number, Buffer>>();
    for (const [type, typeDirectory] of entries(0)) {
        if (type & SUBDIRECTORY || !(typeDirectory & SUBDIRECTORY)) continue;
        const byId = new Map<number, Buffer>();
        for (const [id, languages] of entries(typeDirectory & ~SUBDIRECTORY)) {
            if (id & SUBDIRECTORY || !(languages & SUBDIRECTORY)) continue;
            const [[, leaf]] = entries(languages & ~SUBDIRECTORY);
            const data = fileOffset(pe.readUInt32LE(root + leaf));
            byId.set(id, pe.subarray(data, data + pe.readUInt32LE(root + leaf + 4)));
        }
        byType.set(type, byId);
    }
    return byType;
}

type Pixel = "transparent" | "black" | "white" | "invert";

/** A cursor group's one image, as a 1-bit DIB with its AND mask, decoded. */
function cursor(res: Map<number, Map<number, Buffer>>, group: number) {
    const directory = res.get(RT_GROUP_CURSOR)?.get(group);
    if (!directory || directory.readUInt16LE(4) !== 1) throw new Error(`cursor group ${group} isn't one image`);
    const id = directory.readUInt16LE(6 + 12);
    const resource = res.get(RT_CURSOR)?.get(id);
    if (!resource) throw new Error(`cursor ${id} is missing`);
    const hotspot = [resource.readUInt16LE(0), resource.readUInt16LE(2)] as const;
    const dib = resource.subarray(4);
    const width = dib.readInt32LE(4);
    const height = dib.readInt32LE(8) / 2;
    if (dib.readUInt32LE(0) !== 40 || dib.readUInt16LE(14) !== 1) throw new Error(`cursor ${id} isn't a 1-bit DIB`);
    const palette = [0, 1].map((i) => dib.readUIntLE(40 + 4 * i, 3));
    if (palette[0] !== 0x000000 || palette[1] !== 0xffffff) throw new Error(`cursor ${id} isn't black and white`);
    const stride = Math.ceil(width / 32) * 4;
    const xor = 40 + 8;
    const and = xor + stride * height;
    const bit = (offset: number, x: number, y: number) =>
        (dib[offset + (height - 1 - y) * stride + (x >> 3)] >> (7 - (x & 7))) & 1;
    const pixels: Pixel[] = [];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const white = bit(xor, x, y) === 1;
            if (bit(and, x, y) === 0) pixels.push(white ? "white" : "black");
            else pixels.push(white ? "invert" : "transparent");
        }
    }
    return { width, height, hotspot, pixels };
}

/** An image's RGBA, with screen-invert pixels as `invert`. */
function rgba(pixels: readonly Pixel[], invert: "black" | "white"): Buffer {
    const colours = { transparent: [0, 0, 0, 0], black: [0, 0, 0, 255], white: [255, 255, 255, 255] };
    return Buffer.from(pixels.flatMap((p) => colours[p === "invert" ? invert : p]));
}

/**
 * A PNG's chunks without its pHYs. libvips writes one for raw input at its default of 1 pixel per millimetre, which
 * a browser that read an image's density from it would draw at almost four times the size.
 */
function withoutPhys(png: Buffer): Buffer {
    const kept = [png.subarray(0, 8)];
    for (let at = 8; at < png.length; ) {
        const end = at + 12 + png.readUInt32BE(at);
        if (png.toString("latin1", at + 4, at + 8) !== "pHYs") kept.push(png.subarray(at, end));
        at = end;
    }
    return Buffer.concat(kept);
}

/** A palette PNG of `raw`, checked to decode back to exactly its pixels. */
async function png(raw: Buffer, width: number, height: number): Promise<Buffer> {
    const encoded = withoutPhys(
        await sharp(raw, { raw: { width, height, channels: 4 } })
            .png({ palette: true, colours: 4, dither: 0, effort: 10, compressionLevel: 9 })
            .toBuffer(),
    );
    const decoded = await sharp(encoded).ensureAlpha().raw().toBuffer();
    for (let p = 0; p < raw.length; p += 4) {
        const same =
            raw[p + 3] === 0 ? decoded[p + 3] === 0 : raw.subarray(p, p + 4).equals(decoded.subarray(p, p + 4));
        if (!same) throw new Error("the PNG doesn't decode to its pixels");
    }
    return encoded;
}

const input = process.argv[2];
if (!input) throw new Error("usage: node scripts/xpCursors.ts path/to/user32.dll");
const dll = readFileSync(input);
if (createHash("sha256").update(dll).digest("hex") !== USER32_SHA256) {
    throw new Error(`${input} isn't XP SP3's user32.dll 5.1.2600.5512`);
}
const res = resources(dll);

const light: string[] = [];
const dark: string[] = [];
for (const { keyword, group, idc, alsoFor } of CURSORS) {
    const { width, height, hotspot, pixels } = cursor(res, group);
    const note = alsoFor.length ? `${idc}; also ${alsoFor.join(", ")}` : idc;
    const value = async (invert: "black" | "white") => {
        const uri = `data:image/png;base64,${(await png(rgba(pixels, invert), width, height)).toString("base64")}`;
        return `/* ${note} */\n--xp-cursor-${keyword}: url("${uri}") ${hotspot[0]} ${hotspot[1]}, ${keyword};`;
    };
    light.push(await value("black"));
    if (pixels.includes("invert")) dark.push(await value("white"));
}

const indent = (block: string, depth: number) =>
    block
        .split("\n")
        .map((line) => " ".repeat(4 * depth) + line)
        .join("\n");

writeFileSync(
    OUT,
    `/*
 * Generated by scripts/xpCursors.ts; don't edit by hand. Windows XP's default cursors, as values for CSS's \`cursor\`,
 * each image inlined, set while a play page is showing (${SCOPE}).
 * Use one as \`cursor: var(--xp-cursor-wait)\`. The keyword after each image is the fallback.
 *
 * They're Microsoft's, and none of this repository's licences covers them. They're the "Windows Default" scheme, the
 * cursors built into XP SP3's user32.dll, unchanged: 32 x 32 with the resource's hotspot. The script says where that
 * came from, and how each keyword's cursor was chosen. The I-beam and the crosshair invert the screen in XP, which no
 * image format can do: they're black, as XP shows them over white, and white in dark mode.
 */

${SCOPE} {
${light.map((block) => indent(block, 1)).join("\n")}
}

@media (prefers-color-scheme: dark) {
    ${SCOPE} {
${dark.map((block) => indent(block, 2)).join("\n")}
    }
}
`,
);
console.log(`wrote ${OUT}: ${light.length} cursors, ${dark.length} with a dark-mode variant`);
