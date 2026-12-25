// Was this script started itself, or only imported by another one? Node gives import.meta.url with links resolved and
// argv[1] as it was typed: compared as they are, a script started through a linked folder does nothing and says so to
// nobody.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function isMain(meta) {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(meta.url)); } catch { return false; } // node -e
}
