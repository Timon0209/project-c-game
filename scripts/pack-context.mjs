import fs from "node:fs";
import path from "node:path";

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("Nutzung: node scripts/pack-context.mjs <datei1> <datei2> ...");
  process.exit(1);
}

const parts = [
  "=== PROJECT STATE ===",
  fs.existsSync("docs/PROJECT_STATE.md")
    ? fs.readFileSync("docs/PROJECT_STATE.md", "utf8")
    : "(keine PROJECT_STATE.md gefunden)"
];

for (const file of files) {
  const fullPath = path.resolve(file);
  const content = fs.readFileSync(fullPath, "utf8");
  parts.push(`\n=== FILE: ${file} ===\n${content}`);
}

fs.writeFileSync("_context-pack.txt", parts.join("\n"), "utf8");
console.log(`Gespeichert in _context-pack.txt (${files.length} Dateien).`);