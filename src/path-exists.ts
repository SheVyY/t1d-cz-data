// node:fs/promises has no async exists(); this is the one shared check for optional raw and
// output files, so a missing optional source skips its table instead of stopping the build.
import { access } from "node:fs/promises";

/** Resolves true when `filePath` can be reached, false when it is missing or unreadable. */
export async function pathExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
