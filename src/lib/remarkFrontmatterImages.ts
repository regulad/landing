// A remark plugin, which next.config.ts runs on content/'s MDX after remark-mdx-frontmatter: it makes each image the
// frontmatter names (IMAGE_KEYS) an import of it, as rehype-mdx-import-media makes a Markdown image's path, so that
// `opengraphThumbnail: "@gimp/dl30rock.og.png"` reaches src/lib/content.ts as the image's StaticImageData, its URL and
// size, rather than as the path. YAML holds only literal values, and remark-mdx-frontmatter's own options can't import
// one: a parser of its own is a function, which Turbopack can't take. The path is imported as written, by an alias
// such as `@gimp/` or `@/`, and fails the build if it's not there. @next/mdx loads this with Node.js's own import(),
// not through the bundler, so it imports nothing Node.js can't load by itself.

/** The frontmatter's keys whose value is an image's path, each one ContentMetadata takes as an image (content.ts). */
const IMAGE_KEYS = new Set(["opengraphThumbnail", "titleBackground"]);

/** What this reads and writes of estree, whose own types aren't one of the site's dependencies. */
type EstreeNode = { type: string; [key: string]: unknown };
type Property = EstreeNode & { key: EstreeNode & { name?: string; value?: unknown }; value: EstreeNode & { value?: unknown } };
/** What this reads of mdast: the ESM that remark-mdx-frontmatter adds, `export const metadata = {...}`. */
type MdastNode = { type: string; data?: { estree?: EstreeNode & { body: EstreeNode[] } }; children?: MdastNode[] };

/** The object `export const <name> = {...}` in `program` assigns, if it has one. */
function exportedObject(program: { body: EstreeNode[] }, name: string): (EstreeNode & { properties: Property[] }) | undefined {
    for (const statement of program.body) {
        const declaration = statement.declaration as EstreeNode | null | undefined;
        if (statement.type !== "ExportNamedDeclaration" || declaration?.type !== "VariableDeclaration") continue;
        for (const declarator of declaration.declarations as (EstreeNode & { id: EstreeNode & { name?: string }; init?: EstreeNode })[]) {
            if (declarator.id.name === name && declarator.init?.type === "ObjectExpression") {
                return declarator.init as EstreeNode & { properties: Property[] };
            }
        }
    }
    return undefined;
}

export default function remarkFrontmatterImages({ name = "metadata" }: { name?: string } = {}) {
    return (tree: MdastNode) => {
        for (const node of tree.children ?? []) {
            const program = node.type === "mdxjsEsm" ? node.data?.estree : undefined;
            const metadata = program && exportedObject(program, name);
            if (!program || !metadata) continue;
            metadata.properties.forEach((property, index) => {
                const key = property.key.type === "Identifier" ? property.key.name : property.key.value;
                const path = property.value.value;
                if (property.type !== "Property" || typeof key !== "string" || !IMAGE_KEYS.has(key) || typeof path !== "string") return;
                const local = { type: "Identifier", name: `_frontmatter_image_${index}` };
                program.body.unshift({
                    type: "ImportDeclaration",
                    specifiers: [{ type: "ImportDefaultSpecifier", local }],
                    source: { type: "Literal", value: path },
                    attributes: [],
                });
                property.value = { ...local };
            });
        }
    };
}
