import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { FC, ReactElement, ReactNode } from "react";
import sharp from "sharp";
import { logoSvg } from "@/components/ui/logo/logo";
import { bio, socials } from "@/constants";
import { javaRandomFloats } from "@/lib/minecraftPortal";
import { PAGE_SCALE, PAGE_VIEWPORT } from "./portalCard";

// The top of the work side's front page, /, as Satori draws it for the OpenGraph cards
// (portalCard.ts), in the cards' viewport (PAGE_VIEWPORT): the header, and the hero with the
// portrait, over a still of the particle background. It lays out as the page does at that width,
// on either side of Tailwind's md breakpoint, with the page's own sizes and colours, measured in
// Chrome (src/app/(work)/page.tsx and layout.tsx, and the theme in globals.css).

const FOREGROUND = "#020817";
const MUTED = "#64748b";
const BORDER = "#e2e8f0";
const HEADER_HEIGHT = 64;
/** Tailwind's md breakpoint, from which the page lays out wide. */
const MD = 768;
/** max-w-5xl, the hero's widest. */
const HERO_MAX_WIDTH = 1024;
/** max-w-100, the portrait's widest. */
const PORTRAIT_MAX = 400;
/**
 * Dots of the particle background to a square pixel of its canvas: about as many as the live page
 * shows, 100 over a 1200 × 882 canvas, counted by eye.
 */
const PARTICLE_DENSITY = 100 / (1200 * 882);

/** A react-icons icon as a plain <svg>, `size` pixels square, drawn in `color`. */
function iconSvg(Icon: FC, size: number, color: string): ReactElement {
    // Calling the icon gives react-icons' IconBase element, holding the icon's attributes and paths.
    // IconBase draws its <svg> through a context consumer, which Satori can't run, so this draws it
    // with IconBase's own defaults (react-icons 5.7.0's lib/iconBase.mjs).
    const { attr, children } = (Icon({}) as ReactElement<{ attr: Record<string, string>; children: ReactNode }>).props;
    const own = Object.fromEntries(Object.entries(attr).map(([name, value]) => [name, value === "currentColor" ? color : value]));
    return (
        <svg stroke={color} fill={color} strokeWidth="0" {...own} width={size} height={size} xmlns="http://www.w3.org/2000/svg">
            {children}
        </svg>
    );
}

/**
 * A still of the particle background (particleBackground.tsx) under the header: its dots and the
 * links between near ones, in its colours and sizes, fading toward the bottom as its gradient fades
 * them. Placed by a seeded Random, so every build draws the same still.
 */
function particles(width: number, height: number): ReactElement {
    // The canvas is 140% of the viewport's height, and the gradient over it runs its whole height;
    // the canvas itself is at 80% opacity.
    const canvasHeight = PAGE_VIEWPORT.height * 1.4;
    const fade = (y: number) => 0.8 * Math.max(0, 1 - y / canvasHeight);
    const random = javaRandomFloats(1n);
    const dots = Array.from({ length: Math.round(PARTICLE_DENSITY * width * canvasHeight) }, () => ({
        x: random() * width,
        y: random() * canvasHeight,
        r: 2 + random() * 2,
    })).filter(({ y }) => y < height + 4);
    const links: ReactElement[] = [];
    dots.forEach((a, i) => {
        for (const b of dots.slice(i + 1)) {
            const distance = Math.hypot(a.x - b.x, a.y - b.y);
            if (distance > 40) continue;
            const opacity = 0.5 * (1 - distance / 40) * fade((a.y + b.y) / 2);
            links.push(<line key={`${i}-${links.length}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#808080" strokeWidth={1} strokeOpacity={opacity} />);
        }
    });
    return (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} xmlns="http://www.w3.org/2000/svg" style={{ position: "absolute", top: HEADER_HEIGHT, left: 0 }}>
            {links}
            {dots.map(({ x, y, r }, i) => (
                <circle key={i} cx={x} cy={y} r={r} fill="#3C8CC6" fillOpacity={0.7 * fade(y)} />
            ))}
        </svg>
    );
}

/** The work side's front page, for Satori. */
export async function workHome(): Promise<ReactElement> {
    const { width, height } = PAGE_VIEWPORT;
    const md = width >= MD;
    // px-4 md:px-6, py-12 md:py-20, gap-8 md:gap-12; one column, or two from md.
    const gutter = md ? 24 : 16;
    const heroWidth = Math.min(width, HERO_MAX_WIDTH) - 2 * gutter;
    const gap = md ? 48 : 32;
    const columnWidth = md ? (heroWidth - gap) / 2 : heroWidth;
    const portraitSize = Math.min(PORTRAIT_MAX, columnWidth);
    // The portrait's pixels at the card's scale, so it's as sharp as the rest.
    const portrait = await sharp(await readFile(join(process.cwd(), "src/assets/portrait.jpeg")))
        .resize(Math.round(portraitSize * PAGE_SCALE))
        .jpeg({ quality: 90 })
        .toBuffer();
    // The header's logo: 1.5em of the 18px title, its stroke to Libre Franklin 500's stems.
    const logo = logoSvg(1.5, 0.106, FOREGROUND);
    const logoHeight = 27;

    return (
        <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "white", color: FOREGROUND, fontFamily: "Libre Franklin" }}>
            {particles(width, height - HEADER_HEIGHT)}
            <div style={{ display: "flex", alignItems: "center", flexShrink: 0, height: HEADER_HEIGHT, padding: `0 ${gutter}px`, borderBottom: `1px solid ${BORDER}` }}>
                <img src={`data:image/svg+xml;base64,${Buffer.from(logo.svg).toString("base64")}`} width={logoHeight * logo.aspectRatio} height={logoHeight} alt="" />
                <span style={{ marginLeft: 8, fontSize: 18, fontWeight: 500 }}>Parker Wahle</span>
                <span style={{ marginLeft: 24, fontSize: 16, color: MUTED }}>Contact</span>
            </div>
            <div
                style={{
                    display: "flex",
                    flexDirection: md ? "row" : "column",
                    flexShrink: 0,
                    gap,
                    padding: `${md ? 80 : 48}px ${(width - Math.min(width, HERO_MAX_WIDTH)) / 2 + gutter}px`,
                }}
            >
                {/* From md, it's as tall as the portrait beside it, and centred on it. Satori fails on a
                    style property set to undefined, so the height is left out otherwise. */}
                <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: columnWidth, gap: 16, ...(md && { height: portraitSize }) }}>
                    <div style={{ fontSize: md ? 48 : 36, fontWeight: 700, lineHeight: md ? 1 : 40 / 36 }}>Parker Wahle</div>
                    <div style={{ fontSize: md ? 20 : 18, lineHeight: md ? 28 / 20 : 28 / 18, color: MUTED }}>{bio.trim()}</div>
                    <div style={{ display: "flex", gap: 16 }}>
                        {socials.filter((social) => social.isPriority).map((social) => (
                            <div key={social.name} style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, border: `1px solid ${BORDER}`, borderRadius: 6, background: "white" }}>
                                {iconSvg(social.iconComponent, 24, FOREGROUND)}
                            </div>
                        ))}
                    </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", width: columnWidth }}>
                    <img src={`data:image/jpeg;base64,${portrait.toString("base64")}`} width={portraitSize} height={portraitSize} style={{ borderRadius: 12 }} alt="" />
                </div>
            </div>
        </div>
    );
}
