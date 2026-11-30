// What the photo store's scripts share of ExifTool: exiftool-vendored's, told AnalogExif's XMP schema, and the check
// that a photo carries no metadata but its colour profile.

import { join } from "node:path";
import { DefaultExiftoolArgs, ExifTool } from "exiftool-vendored";

/**
 * An ExifTool that knows AnalogExif's XMP schema (analogExif.config), which a scan's film is in. `-config` has to come
 * first among ExifTool's arguments, so it goes before exiftool-vendored's own. End it when you're done with it.
 */
export function exifTool(): ExifTool {
    return new ExifTool({
        exiftoolArgs: ["-config", join(import.meta.dirname, "analogExif.config"), ...DefaultExiftoolArgs],
    });
}

/**
 * The metadata groups (ExifTool's family 0) a photo in the store may carry: the JFIF and Adobe segments, which say how
 * its image data decodes, and its ICC profile, which says what its colours are, besides what ExifTool reports of the
 * file itself and derives from the rest. ExifTool's `-all=` keeps the Adobe segment, since removing it "may affect the
 * appearance of the image" (its documentation, -TAG[+-^]=).
 */
const KEPT_GROUPS = new Set(["ExifTool", "File", "Composite", "JFIF", "Adobe", "ICC_Profile"]);

/** Tags in KEPT_GROUPS that are metadata a person wrote, all the same: a JPEG's comment segment. */
const STRAY_TAGS = new Set(["File:Comment"]);

/**
 * The tags `photo` carries that a photo in the store mustn't, by group: everything but KEPT_GROUPS, and STRAY_TAGS.
 * It reads the whole file, without exiftool-vendored's default `-fast`, which skips what may follow a JPEG's image.
 */
export async function strayTags(exiftool: ExifTool, photo: string): Promise<string[]> {
    const tags = await exiftool.readRaw<Record<string, unknown>>(photo, { readArgs: ["-G0", "-a"] });
    return Object.keys(tags).filter((tag) => {
        const group = tag.split(":")[0];
        return tag.includes(":") && (!KEPT_GROUPS.has(group) || STRAY_TAGS.has(tag));
    });
}
