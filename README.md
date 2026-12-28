# FluxDrop

Fix files in the browser, and share them with a six-digit code or straight to a nearby device. No account.

## Run it

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` | Static site in `out/`, with its security policy and offline support |
| `npm run preview` | Serves `out/` on port 4173, with the same headers as the host |
| `npm test` | Unit tests |
| `npm run build:test`, then `npm run test:e2e` | Browser tests in installed Chrome, with the sharing service running on this computer |
| `npm run introducer` | Runs the sharing service on this computer, for trying codes with `npm run dev`. Run `npm --prefix introducer install` once first. |

After `build:test`, run `npm run build` again before publishing. The test build looks for the introducer on `localhost`.
Offline support, cameras and device pairing need HTTPS (or `localhost`).

## Put it online with AWS Amplify

Connect the repository. `amplify.jsonc` tells Amplify to run `npm run build` and publish `out/`. Its `name` must match the app's name in Amplify. If `/sw.js` is missing on the live site, Amplify ignored that file: set the same build command and output folder in the app's build settings.

Amplify can't send security headers for a static site, so the rules in `scripts/policy.mjs` are written into every page, and the service worker adds them again to saved pages. The rule against other sites framing FluxDrop only works from the second visit. Cloudflare Pages and Netlify read `out/_headers` and apply everything from the first.

## Turn on sharing by code

Until `site.config.json` has a service address, only direct sharing by QR code is offered.

1. In the Cloudflare dashboard, turn on R2. It's free up to 10 GB but may ask for a payment card.
2. In `introducer/wrangler.jsonc`, check that `ALLOWED_ORIGINS` has your site's address.
3. In `introducer/`, run `npm install`, `npx wrangler login`, `npx wrangler r2 bucket create fluxdrop-files`, then `npm run deploy`.
4. Add a cleanup rule in case the service ever fails to delete something: `npx wrangler r2 bucket lifecycle add fluxdrop-files cleanup --expire-days 2 --abort-multipart-days 1`.
5. Put the address it prints in `site.config.json`, then build and publish the site again.

Limits are in `introducer/src/files.ts` and `wrangler.jsonc`: 1 GB per code, 24 hours, 3 GB per person and 9 GB for everyone together. Anyone can upload, so expect some misuse. Files are encrypted, so you can't scan them, but you can delete any of them in the R2 dashboard.

## Layout

- `src/config/tools.ts` lists every tool. `src/features/tools/tool-view.tsx` connects each to its screen.
- `src/workers/` does the heavy work off the main thread. Each worker type has one job.
- `src/lib/signal.ts` packs a WebRTC handshake into a QR code. `src/features/transfer/peer.ts` runs the link.
- `introducer/` is the Cloudflare service behind six-digit codes. `files.ts` keeps shared files for a day. `notes.ts` runs notes that several people edit at once. `index.ts` introduces two devices that want to connect directly.
- `src/lib/cloud.ts` encrypts, uploads and downloads shared files. `src/features/share/` has the screens.
- `src/lib/` holds logic with no interface. It's covered by `tests/lib.test.ts`.
- `scripts/postbuild.mjs` writes each page's security policy and the service worker.

## Things to know

- QR pairing uses no STUN, TURN or signalling server, so both devices must be on the same network.
- Files shared with a code are encrypted in the browser. Without a password the key is stored beside them, so only a password keeps them private from whoever runs the service.
- Live notes are Yjs documents, up to 1 MB, 20 people each and 2,000 at once. The service can read them. `src/lib/note-link.ts` keeps a note in step and catches up after a dropped connection.
- Idle notes must let the service sleep, or they use up the free allowance. That's why cursors are sent only when they move, and pings are answered automatically.
- Connecting nearby with six digits uses the introducer and Cloudflare's STUN. There is no TURN, so some networks still block the connection.
- Those codes can be guessed, so both people confirm three words before anything is shared. The first device commits to a random number before the words are worked out. Don't remove either step.
- `@jsquash/avif` is loaded from its single-threaded file on purpose. Its main entry hangs the bundler.
- The service worker returns fresh responses for worker scripts. Cached ones lose the settings after `#` and fail to start.
- The security policy also applies to HTML parsed by "Web page to text", so `<base>` has no effect there.
