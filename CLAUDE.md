# Estéfano Gómez — portfolio

Static site: plain HTML, CSS and JavaScript, no build step, no package.json. GSAP, ScrollTrigger and Lenis are vendored in `vendor/` (do not edit them). See README.md for the file map.

- `main.js` is a single ~34 KB script; the collection in `pieces.js` drives the carousel. See README.md for the local editor.
- `styles.css` keeps its colours as variables at the top.
- `main` deploys straight to Cloudflare Pages (https://estefano.design) and a GitHub Pages backup, so every pushed commit is live within minutes. Cloudflare publishes only the files listed in `scripts/build.mjs`.

## Checks

- `node scripts/check.mjs`: main.js parses, every referenced local file exists, in-page anchors resolve, CSS braces balance. Run it after any change.
- Visual changes also need a look in the browser: `npx http-server . -p 5173`, then http://localhost:5173 (the dither portrait needs a server).

## Delegation (`/delegate` skill)

Claude plans, writes specs and verifies; Codex and DeepSeek do the typing. Tools and template: `C:\Users\Estefano\Documents\agent-orchestrator`.

**Before delegating**
- Work on a branch (`delegate/<topic>`), never directly on `main`: `main` is the live site.
- Clean git tree outside `tasks/`. `tasks/` is gitignored on purpose: Pages would otherwise publish specs, worker logs and the cost ledger.

**Who does what on this site**
- **DeepSeek** (`--files` only, cannot see the repo): copy rewrites in `index.html`, filling or reshaping the `PIECES` list, a self-contained CSS block for one section, alt text and credits. Pass only the files it edits plus what they must match; it returns whole files, so keep it to `index.html` / `styles.css` / small pieces rather than all of `main.js` at once.
- **Codex** (reads the repo, runs commands): edits spanning `main.js` + `styles.css` + `index.html`, refactors inside `main.js`, accessibility passes, fixing whatever `node scripts/check.mjs` reports.
- **Keep it yourself**: motion and animation feel (GSAP timings, easing, the dither portrait, the cursor grid), layout and visual design calls, anything that needs judging on screen, one-line tweaks.

**Every spec** (`tasks/T<N>-<slug>.md`, from the template)
- `Allowed files:` lists exact files. Never `vendor/*` or `assets/*` binaries.
- `Done when:` always includes `node scripts/check.mjs` prints `check: OK`, plus a concrete visible result for Claude to confirm in the browser (e.g. "the About section shows the new paragraph; no console errors").
- Two specs never share a file. In practice `main.js` is one task at a time.

**After a worker runs**
1. Read only the tool's summary; open `tasks/*.codex.log` / `*.deepseek.md` only if it shows a problem.
2. `node scripts/check.mjs`, `git diff --stat`, read the diff of anything risky.
3. Preview in the browser for anything visible, at desktop and phone width.
4. Commit on the branch; merge to `main` (= publish) only when the user says so.
