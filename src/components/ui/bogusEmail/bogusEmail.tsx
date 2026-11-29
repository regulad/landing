import { RestoreOnCopy } from "./restoreOnCopy";

// U+FF20 FULLWIDTH COMMERCIAL AT, &#xFF20;, which stands in for the address's "@".
const FULLWIDTH_AT = String.fromCodePoint(0xff20);

/**
 * An email address written with U+FF20 FULLWIDTH COMMERCIAL AT in place of its "@", so that
 * scrapers searching the page for "@" pass it by. Copying it puts the real address on the
 * clipboard (`restoreOnCopy.tsx`).
 *
 * This half is a server component, so `email` itself never reaches the browser: React serializes
 * a client component's props into the page, and the props of `RestoreOnCopy` hold only the
 * stand-in. Rendered from a client component, it would be bundled into the client with whatever
 * that component passes it.
 *
 * The site's Latin faces don't have U+FF20, so it's drawn in Noto Sans JP, from the root layout,
 * as !important: the play side's classic.css gives every span Tinos, which would otherwise leave
 * the glyph to whatever face the device has.
 */
export function BogusEmail({ email }: Readonly<{ email: `${string}@${string}` }>) {
    const at = email.lastIndexOf("@");

    return (
        <RestoreOnCopy from={FULLWIDTH_AT} to="@">
            {/* One line: browsers break lines after a fullwidth character, as in CJK text, which would
                split the address at its stand-in. */}
            <span className="whitespace-nowrap">
                {email.slice(0, at)}
                <span className="font-fullwidth!">{FULLWIDTH_AT}</span>
                {email.slice(at + 1)}
            </span>
        </RestoreOnCopy>
    );
}
