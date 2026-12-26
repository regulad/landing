/**
 * A YouTube video in content (src/mdx-components.tsx), `<ContentYTNC videoId="SUK60jpN4UA" />`: YouTube's player, from
 * youtube-nocookie.com, its privacy-enhanced mode, across the column at 16:9. It's lazy, so a browser with scripts asks
 * Google for nothing until it's scrolled near. The privacy policy (content/privacy.mdx) says what Google then gets.
 *
 * MDX isn't type-checked, so a videoId that's missing, or a whole address in its place, fails the build here.
 */
export function ContentYTNC({ videoId }: { videoId: string }) {
    if (typeof videoId !== "string" || !/^[\w-]+$/.test(videoId)) {
        throw new Error(`<ContentYTNC> takes a YouTube video's ID as its videoId, not ${JSON.stringify(videoId)}`);
    }
    return (
        <iframe
            src={`https://www.youtube-nocookie.com/embed/${videoId}`}
            title="YouTube video player"
            className="aspect-video h-auto w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
            allowFullScreen
        />
    );
}
