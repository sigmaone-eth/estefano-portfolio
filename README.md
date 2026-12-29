# Estéfano Gómez — portfolio

Cloudflare Pages serves the [portfolio](https://estefano.design/) from main (project `estefano-portfolio`, build `node scripts/check.mjs && node scripts/build.mjs`, output `dist`). GitHub Pages keeps a [backup copy](https://sigmaone-eth.github.io/estefano-portfolio/). DNS for estefano.design is on Cloudflare; the domain is registered at GoDaddy. The [admin link](https://estefano.design/admin/) opens the password-protected studio. The Worker in `api/` serves it through routes on estefano.design/admin; `admin/index.html` only forwards the GitHub Pages copy there.

## Live changes

- **Work** lets you hide or restore pieces in place. Use Keep edits before selecting another piece. Publish work applies the current form and all pending work changes together. Drafts last only in the current browser tab. Editing a hidden piece keeps it hidden. You can add a piece, replace its video or edit the title, description, date, format, section, order and link. Instagram links show a button and other websites show a Link row. Publish a web-ready H.264 MP4 up to 20 MB, plus an optional full-screen version with sound. The browser captures the first frame. Choose Featured under Gallery size to give a piece a large tile. Automatic gives tiles equal width within each row. Tiles crop to fit and the full-screen view fits the whole video. A muted player does not strip an audio track from a hosted upload.
- **Portrait trail** accepts JPEG, PNG and WebP images. Select several at once, move them with the arrows, then publish. Hide keeps a photo in the editor and Restore returns it to the same spot. Publish trail applies both actions. Hidden photos count toward the 30-image limit. An empty trail disables the floating photos. The main portrait stays in place.
- **Inquiries** shows project requests. Mark them read, archive, restore or open a reply in your email app. The inbox refreshes every minute while visible. It does not send email notifications.
- **Analytics** shows visits, page views, inquiries, sources, countries and devices for the last 7, 30 or 90 days, from Cloudflare Web Analytics.
- The two publish buttons save independently. Refresh the portfolio to see changes. Media can take time to propagate. Uploaded media is public and removing a reference does not erase the file. Only upload files intended for public access.

## Local preview and video preparation

Run `node scripts/admin.mjs` from this folder with Node 22 and FFmpeg on PATH. Open [the local editor](http://127.0.0.1:5173/admin) to encode MP4, MOV or WebM clips into silent, fast-start 30 fps MP4s with no B-frames. This editor writes local files and the fallback catalog only. Upload the resulting MP4 from `assets/work/` in the hosted studio to publish. Use short clips with matching first and last frames.

The local preview uses `pieces.js` and the default trail. The deployed page loads the public catalog from the Worker, and leaves the gallery and trail empty if the request fails to avoid showing hidden items. The gallery keeps all published projects (attaching Full HD placeholder loops to any without an uploaded video yet) and fills remaining slots up to eight with Full HD studies. An empty catalog leaves the gallery empty.

## Maintenance

- Run `node scripts/check.mjs` and `node --check api/worker.mjs`. Test desktop and mobile before publishing.
- Public interactions are in `main.js`, `site.js` and `loops.js`. GSAP, ScrollTrigger and Lenis are vendored.
- The Worker serves `api/ui/admin/`, stores inquiries, sessions and catalog data in a dedicated D1 database and serves media from KV. The initial schema is in `api/schema.sql`. Use Wrangler from `api/` for Worker deployments. The admin password is a Worker secret. Rotate with `wrangler secret put ADMIN_PASSWORD` and keep the new value outside the repo.
- The Analytics tab needs a Cloudflare API token as a Worker secret. Create a custom token with only Account → Account Analytics → Read, then run `npx wrangler secret put CF_ANALYTICS_TOKEN` from `api/` and paste it. Hosts counted are in `SITE_HOSTS` in `api/wrangler.jsonc`.
- Push the `staging` branch to try changes at a separate Cloudflare Pages preview address. Preview addresses show the branch's own `pieces.js` instead of the studio's catalog and do not send inquiries.
- A main branch push deploys the static site. `scripts/build.mjs` lists the files that are published on Cloudflare; add any new top-level file there. Response headers are in `_headers`. Worker changes need a separate Wrangler deployment.
