import React from "react";
import type { FooterSegment } from "@/constants";

// Draws one line of `footerLines`: its text, with each link an <a> carrying `linkClassName`, so
// that each side's footer styles the links its own way.
export function FooterLine({ segments, linkClassName }: Readonly<{ segments: readonly FooterSegment[], linkClassName?: string }>) {
    return segments.map((segment, index) =>
        typeof segment === "string"
            ? <React.Fragment key={index}>{segment}</React.Fragment>
            : <a key={index} href={segment.url} className={linkClassName}>{segment.text}</a>
    );
}
