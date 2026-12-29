// Quick sanity check for the static site. No dependencies.
// Run from the project root: node scripts/check.mjs
// Exits 1 and lists the problems if anything is broken, prints "check: OK" otherwise.
import { readFileSync, existsSync } from "node:fs";
import { Script } from "node:vm";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = f => readFileSync(join(root, f), "utf8");
const problems = [];

// 1. JavaScript parses. Compiled in-process (not run), so it also works inside
//    sandboxes that block child processes, such as Codex's.
for (const f of ["main.js", "loops.js", "pieces.js", "site.js", "admin.js", "api/ui/admin/studio.js"]) {
  try {
    new Script(read(f), { filename: f });
  } catch (e) {
    const where = (e.stack || "").split("\n").slice(0, 3).join("\n");
    problems.push(`${f} does not parse: ${e.message}\n${where}`);
  }
}

// 2. Every local file the site references exists.
const html = read("index.html");
const editor = read("admin.html");
const js = read("main.js") + read("pieces.js");
const catalog = JSON.parse(read("pieces.js").trim().slice("window.portfolioPieces = ".length, -1));
if (!catalog.length) problems.push("empty portfolio");
for (const piece of catalog) {
  if (!piece.title || !piece.img) problems.push("missing title or cover");
  for (const asset of [piece.img, piece.video, piece.videoHd].filter(Boolean)) {
    if (!existsSync(join(root, asset))) problems.push("missing media: " + asset);
  }
}
const css = read("styles.css");
const isLocal = p => p && !/^(https?:|mailto:|tel:|data:|#|\/\/)/.test(p) && !p.endsWith("/");
const refs = new Set([
  ...[...(html + editor).matchAll(/\b(?:src|href)="([^"]+)"/g)].map(m => m[1]),
  ...[...js.matchAll(/['"`]((?:assets|vendor)\/[^'"`$]+)['"`]/g)].map(m => m[1]),
  ...[...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map(m => m[1]),
]);
for (const ref of refs) {
  const path = ref.split(/[?#]/)[0];
  if (isLocal(path) && !existsSync(join(root, path))) problems.push(`missing file: ${path}`);
}

// 3. In-page anchors point at ids that exist.
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
for (const [, id] of html.matchAll(/href="#([^"]+)"/g))
  if (!ids.has(id)) problems.push(`index.html links to #${id}, but no element has id="${id}"`);

// 4. CSS braces balance (comments and strings ignored).
const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, "");
let depth = 0;
for (const ch of cssCode) {
  if (ch === "{") depth++;
  if (ch === "}" && --depth < 0) break;
}
if (depth !== 0) problems.push(`styles.css has unbalanced braces (${depth > 0 ? "missing }" : "extra }"})`);

// 5. The page still loads its own files.
const pageFiles = new Set([...html.matchAll(/\b(?:src|href)="([^"?#]+)(?:[?#][^"]*)?"/g)].map(m => m[1]));
for (const f of ["styles.css", "pieces.js", "loops.js", "site.js", "main.js"])
  if (!pageFiles.has(f)) problems.push(`index.html no longer references ${f}`);

if (problems.length) {
  console.error(`check: ${problems.length} problem(s)\n- ` + problems.join("\n- "));
  process.exit(1);
}
console.log("check: OK");
