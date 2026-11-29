import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import type { ComponentProps } from "react";

// The components @next/mdx draws content/'s MDX with, which Next.js requires of the App Router
// (its "mdx-components.tsx" convention). Everything is plain HTML, which each side styles, but
// links.

/**
 * A link in content: to a page of this site through Next.js's <Link>, so it navigates client-side,
 * prefetched and through the sides' view transitions, as the site's own links do; to anywhere else
 * as a plain <a>.
 */
function ContentLink({ href = "", ...props }: ComponentProps<"a">) {
    return href.startsWith("/") && !href.startsWith("//") ? <Link href={href} {...props} /> : <a href={href} {...props} />;
}

const components: MDXComponents = {
    a: ContentLink,
};

export function useMDXComponents(): MDXComponents {
    return components;
}
