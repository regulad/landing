import React from "react";
import { FLink } from "@/components/ui/fLink/fLink";
import type { FooterSegment } from "@/constants";

// Draws one line of a footer (`footerLines`, src/constants.ts): its text, with each link carrying `linkClassName`, so
// that each side's footer styles the links its own way, and each run with classes of its own in a <span> carrying them.
// Each link is an <a>, or with `fLinks` an FLink, with the icon of the page it goes to, as the play side's are (Parker,
// 2026-12-08), and only with `fLinks` are the runs drawn that credit an icon an FLink draws (`withFLinks`).
export function FooterLine({ segments, linkClassName, fLinks }: Readonly<{ segments: readonly FooterSegment[], linkClassName?: string, fLinks?: boolean }>) {
    return segments.map((segment, index) => {
        if (typeof segment === "string") return <React.Fragment key={index}>{segment}</React.Fragment>;
        if ("withFLinks" in segment) {
            return fLinks && <FooterLine key={index} segments={segment.withFLinks} linkClassName={linkClassName} fLinks />;
        }
        if (!("url" in segment)) return <span key={index} className={segment.className}>{segment.text}</span>;
        return fLinks
            ? <FLink key={index} href={segment.url} className={linkClassName}>{segment.text}</FLink>
            : <a key={index} href={segment.url} className={linkClassName}>{segment.text}</a>;
    });
}
