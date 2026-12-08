// Formats generated Markdown and JSON with the repository's Prettier config before it is written.
// Generators used to write raw text and rely on a later `pnpm format`, so a plain `pnpm refresh`
// left 17 files that differed from the committed ones only by formatting.
import * as prettier from "prettier";

/**
 * Returns `content` formatted the way `prettier --write` would format the file at `filePath`
 * (the path picks the parser and the `.prettierrc` that applies).
 */
export async function formatForRepo(content: string, filePath: string): Promise<string> {
  const config = (await prettier.resolveConfig(filePath)) ?? {};
  return prettier.format(content, { ...config, filepath: filePath });
}
