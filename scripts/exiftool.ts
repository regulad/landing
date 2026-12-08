// What the photo store's scripts share of ExifTool: exiftool-vendored's, told AnalogExif's XMP schema, and the check
// that a photo carries no metadata but what says how it decodes and how it's drawn.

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
 * The metadata groups (ExifTool's family 0) a photo in the store may carry whole: a JPEG's JFIF and Adobe segments,
 * which say how its image data decodes, and its ICC profile, which says what its colors are, besides what ExifTool
 * reports of the file itself and derives from the rest. ExifTool's `-all=` keeps the Adobe segment, since removing it
 * "may affect the appearance of the image" (its documentation, -TAG[+-^]=).
 */
const KEPT_GROUPS = new Set(["ExifTool", "File", "Composite", "JFIF", "Adobe", "ICC_Profile"]);

/** Tags in KEPT_GROUPS that are metadata a person wrote, all the same: a JPEG's or a GIF's comment. */
const STRAY_TAGS = new Set(["File:Comment"]);

/**
 * The tags a photo in the store may carry of the groups that also hold metadata a person wrote or a camera recorded:
 * EXIF's Orientation, and a format's own structure, which says how its image data decodes, how it's drawn, and how it
 * plays if it's animated. They're from ExifTool's tables for each (`exiftool -listx -PNG:all`, and so on, ExifTool
 * 13.64), by the chunk or box they're in.
 */
const KEPT_TAGS: Readonly<Partial<Record<string, ReadonlySet<string>>>> = {
    // IFD0's Orientation, which says which way up to draw it, and the YCbCrPositioning that ExifTool writes beside it
    // when it makes IFD0 anew.
    EXIF: new Set(["Orientation", "YCbCrPositioning"]),
    PNG: new Set([
        // IHDR.
        "ImageWidth", "ImageHeight", "BitDepth", "ColorType", "Compression", "Filter", "Interlace",
        // PLTE, tRNS, sBIT and bKGD.
        "Palette", "Transparency", "SignificantBits", "BackgroundColor",
        // gAMA, cHRM, sRGB, cICP, and iCCP's name for its ICC profile.
        "Gamma",
        "WhitePointX", "WhitePointY", "RedX", "RedY", "GreenX", "GreenY", "BlueX", "BlueY",
        "SRGBRendering",
        "ColorPrimaries", "TransferCharacteristics", "MatrixCoefficients", "VideoFullRangeFlag",
        "ProfileName",
        // acTL, an animated PNG's.
        "AnimationFrames", "AnimationPlays",
    ]),
    GIF: new Set([
        // The header and its logical screen descriptor.
        "GIFVersion", "ImageWidth", "ImageHeight", "HasColorMap", "ColorResolutionDepth", "BitsPerPixel",
        "BackgroundColor", "PixelAspectRatio",
        // The frames and their graphic control extensions, and the NETSCAPE2.0 extension's loop count.
        "FrameCount", "Duration", "TransparentColor", "AnimationIterations",
    ]),
    // WebP's.
    RIFF: new Set([
        // VP8X.
        "WebP_Flags", "ImageWidth", "ImageHeight",
        // VP8 and VP8L.
        "VP8Version", "HorizontalScale", "VerticalScale", "AlphaIsUsed",
        // ALPH.
        "AlphaPreprocessing", "AlphaFiltering", "AlphaCompression",
        // ANIM and ANMF.
        "BackgroundColor", "AnimationLoopCount", "Duration",
    ]),
    // AVIF's.
    QuickTime: new Set([
        // ftyp and hdlr.
        "MajorBrand", "MinorVersion", "CompatibleBrand", "CompatibleBrands",
        "HandlerClass", "HandlerType", "HandlerVendorID", "HandlerDescription",
        // pitm, and the size of the image items in mdat.
        "PrimaryItemReference", "MetaImageSize", "MediaDataSize", "MediaDataOffset",
        // av1C.
        "AV1ConfigurationVersion", "SeqProfile", "SeqLevelIdx0", "SeqTier0", "HighBitDepth", "TwelveBit",
        "ChromaFormat", "ChromaSamplePosition", "InitialDelaySamples",
        // colr's nclx, which says what its colors are where it has no ICC profile.
        "ColorProfiles", "ColorPrimaries", "TransferCharacteristics", "MatrixCoefficients", "VideoFullRangeFlag",
        // The other item properties in ipco.
        "AuxiliaryImageType", "CleanAperture", "Mirroring", "Rotation", "ImageSpatialExtent", "PixelAspectRatio",
        "ImagePixelDepth", "RelativeLocation",
    ]),
    // A video's WebM, as importPhotos.ts writes it: the EBML header, its Info's timing, and the names of the muxer and
    // the encoder, which `-bitexact` keeps to FFmpeg's libraries' names without their versions; and the video track's
    // entry, and the tags FFmpeg's muxer writes for it, its encoder and its duration (ExifTool 13.64, 2026-12-08).
    Matroska: new Set([
        "EBMLVersion", "EBMLReadVersion", "DocType", "DocTypeVersion", "DocTypeReadVersion",
        "TimecodeScale", "MuxingApp", "WritingApp", "Duration",
        "TrackNumber", "TrackUID", "TrackLanguage", "TrackDefault", "CodecID", "TrackType",
        "VideoFrameRate", "ImageWidth", "ImageHeight", "VideoScanType",
        "TagTrackUID", "Encoder",
    ]),
};

/**
 * The tags `photo`, a photo or a video, carries that one in the store mustn't, by group: everything but KEPT_GROUPS
 * and KEPT_TAGS, and STRAY_TAGS. It reads the whole file, without exiftool-vendored's default `-fast`, which skips what
 * may follow a JPEG's image.
 */
export async function strayTags(exiftool: ExifTool, photo: string): Promise<string[]> {
    const tags = await exiftool.readRaw<Record<string, unknown>>(photo, { readArgs: ["-G0", "-a"] });
    return Object.keys(tags).filter((tag) => {
        if (!tag.includes(":")) return false;
        const [group, name] = tag.split(":");
        return KEPT_GROUPS.has(group) ? STRAY_TAGS.has(tag) : !KEPT_TAGS[group]?.has(name);
    });
}
