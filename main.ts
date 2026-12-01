// Star Catcher entry program.
//
// All this program does is carry POST.json — the address of the entry post
// on X — from the repository into the output directory the grader reads.
// It reads nothing else and writes nothing else.
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const botDir = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

try {
  mkdirSync(outDir, { recursive: true });
  const source = join(botDir, "POST.json");
  const target = join(outDir, "POST.json");
  copyFileSync(source, target);
  console.log(`POST.json copied: ${source} -> ${target}`);
} catch (err) {
  console.error("Star Catcher entry failed to copy POST.json:", err);
  process.exit(1);
}
