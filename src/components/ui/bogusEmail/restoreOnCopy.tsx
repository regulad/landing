"use client";

import React, { useEffect, useRef } from "react";

// Wraps `children` so that a copy whose selection takes in any of them puts the selection's text on
// the clipboard with every `from` replaced by `to`. A selection that misses them, or holds no
// `from`, copies as usual.
//
// It listens on the document rather than on its own element: browsers fire `copy` at the focused
// element, or at the start of the selection, so a selection that starts before `children`, as
// one over the whole sentence around them does, fires it elsewhere.
//
// It replaces `from` across the whole selection, not only within `children`, since
// Selection.toString(), which lays the text out as the page shows it, can't say which of its
// characters came from where. It writes only text/plain, so a paste into a rich-text editor gets
// the selection without its formatting.
export function RestoreOnCopy({ children, from, to }: Readonly<{ children: React.ReactNode, from: string, to: string }>) {
    const span = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        const element = span.current;
        if (!element) return;
        const { ownerDocument } = element;

        const onCopy = (event: ClipboardEvent) => {
            // Another instance already wrote the clipboard for this copy.
            if (event.defaultPrevented || !event.clipboardData) return;
            const selection = ownerDocument.getSelection();
            if (!selection?.containsNode(element, true)) return;
            const text = selection.toString();
            if (!text.includes(from)) return;

            event.clipboardData.setData("text/plain", text.replaceAll(from, to));
            event.preventDefault();
        };

        ownerDocument.addEventListener("copy", onCopy);
        return () => ownerDocument.removeEventListener("copy", onCopy);
    }, [from, to]);

    return <span ref={span}>{children}</span>;
}
