import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(["node_modules", ".git", "dist", "build", ".vscode"]);
const CODE_EXTS = new Set([".js", ".mjs", ".cjs", ".ts", ".html", ".css", ".json"]);

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, acc);
    } else if (CODE_EXTS.has(path.extname(entry.name).toLowerCase())) {
      acc.push(full);
    }
  }
  return acc;
}

const files = walk(ROOT).sort();
const linesOut = ["# Project Auto-Scan", ""];

for (const file of files) {
  const rel = path.relative(ROOT, file).replaceAll("\\", "/");
  const content = fs.readFileSync(file, "utf8");
  const lineCount = content.split(/\r?\n/).length;

  const patterns = [
    ...content.matchAll(/^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)/gm),
    ...content.matchAll(/^\s*(?:export\s+)?class\s+([A-Za-z0-9_]+)/gm),
    ...content.matchAll(/\b(?:socket\.(?:on|emit)|addEventListener)\s*\(\s*["'`]([^"'`]+)["'`]/g),
  ].map((m) => m[1] || m[0].trim());

  linesOut.push(`## ${rel} (${lineCount} Zeilen)`);
  if (patterns.length > 0) {
    linesOut.push(`- Symbole / Events: ${[...new Set(patterns)].slice(0, 25).join(", ")}`);
  }
  linesOut.push("");
}

fs.writeFileSync("docs/AUTO_MAP.md", linesOut.join("\n"), "utf8");
console.log(`docs/AUTO_MAP.md erstellt (${files.length} Dateien).`);