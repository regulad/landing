import sharp from "sharp";
import { fetchOk } from "./cachingFetch";

// The border /_github draws around its card, for regulad/regulad's README: a nether portal's frame,
// one block of Minecraft's obsidian thick, with cobblestone in its corners, which a portal's frame
// leaves out. The card inside is drawn as every card is, at OG_SIZE (portalCard.ts), and left whole.
// Each edge is a run of whole blocks, the next whole number up from the edge's length, squashed
// with nearest-neighbour along the edge, and only along it, to fit it exactly; the corners are
// square. Parker chose squashing over stretching one block fewer, and over scaling or seaming the
// card to fit whole blocks (AGENTS.md, "The OpenGraph cards").
//
// The textures are Mojang's, as the Minecraft Wiki serves them (AGENTS.md, "Licences"), fetched
// through the cards' HTTP cache, kept in this process's memory (cachingFetch.ts), so the wiki is
// asked for them only once the copy here goes stale, not each time a card is drawn.

/** The textures: Mojang's, square, from the Minecraft Wiki's block sprites. */
const TEXTURES = {
    obsidian: "https://minecraft.wiki/images/BlockSprite_obsidian.png",
    cobblestone: "https://minecraft.wiki/images/BlockSprite_cobblestone.png",
} as const;

/**
 * Pixels to a side of each of a texture's texels, across the border, around a card of OG_SIZE: 6, so
 * a 16-texel block is 96 pixels. A card drawn smaller (RENDER_DIVISOR in portalCard.ts) has its
 * border as many times smaller: at half, a block is 48 pixels, as regulad/regulad's README shows the
 * card. Parker tunes it by eye.
 */
const TEXEL_PIXELS = 6;

/**
 * The texture at `url`, as its file, failing with a FetchError on an error status. The wiki serves
 * the textures with `s-maxage=86400`, so a server instance asks for each at most once a day, and
 * then with If-Modified-Since, from their Last-Modified.
 */
async function texture(url: string): Promise<Buffer> {
    return Buffer.from(await (await fetchOk(url)).arrayBuffer());
}

/** A card's size. */
interface Size {
    readonly width: number;
    readonly height: number;
}

/** A border around a card: the card's size, a block wider on each side. */
export interface CardBorder extends Size {
    /**
     * `card`, a frame of the card as RGBA, in the border, as RGBA of the border's size. Every call
     * returns the same buffer, which it draws over.
     */
    around(card: Buffer): Buffer;
}

/** Draws a border around a card of `card`'s size, drawn `scale` times as big as at OG_SIZE. */
export type Bordering = (card: Size, scale: number) => Promise<CardBorder>;

/** The border of obsidian with cobblestone corners, around a card of `card`'s size, `scale` times as big as at OG_SIZE. */
export const obsidianBorder: Bordering = async (card, scale) => {
    const [obsidian, cobblestone] = await Promise.all([texture(TEXTURES.obsidian), texture(TEXTURES.cobblestone)]);
    const { width: texels } = await sharp(obsidian).metadata();
    const block = Math.round(texels * TEXEL_PIXELS * scale);
    const width = card.width + 2 * block;
    const height = card.height + 2 * block;

    /**
     * The side of the border along an edge of the card `length` pixels long, across if `horizontal`
     * and down if not: whole blocks of obsidian, as many as cover it, squashed along it to fit.
     */
    const side = async (length: number, horizontal: boolean) => {
        const run = Math.ceil(length / block) * texels;
        const blocks = await sharp({ create: { width: horizontal ? run : texels, height: horizontal ? texels : run, channels: 4, background: "#000" } })
            .composite([{ input: obsidian, tile: true, gravity: "northwest" }])
            .png()
            .toBuffer();
        return sharp(blocks)
            .resize({ width: horizontal ? length : block, height: horizontal ? block : length, fit: "fill", kernel: "nearest" })
            .png()
            .toBuffer();
    };
    const [across, down, corner] = await Promise.all([
        side(card.width, true),
        side(card.height, false),
        sharp(cobblestone).resize(block, block, { kernel: "nearest" }).png().toBuffer(),
    ]);
    const pixels = await sharp({ create: { width, height, channels: 4, background: "#000" } })
        .composite([
            ...[0, width - block].flatMap((left) => [0, height - block].map((top) => ({ input: corner, left, top }))),
            ...[0, height - block].map((top) => ({ input: across, left: block, top })),
            ...[0, width - block].map((left) => ({ input: down, left, top: block })),
        ])
        .raw()
        .toBuffer();

    const rowBytes = card.width * 4;
    return {
        width,
        height,
        around(frame) {
            for (let y = 0; y < card.height; y++) frame.copy(pixels, ((y + block) * width + block) * 4, y * rowBytes, (y + 1) * rowBytes);
            return pixels;
        },
    };
};
