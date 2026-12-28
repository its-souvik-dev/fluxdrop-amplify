# FluxDrop

Fix files and send them straight to another device, all in the browser. No account, no uploads, no backend.

## Run it

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` | Static site in `out/`, with its security policy and offline support |
| `npm run preview` | Serves `out/` on port 4173, with the same headers as the host |
| `npm test` | Unit tests |
| `npm run build:test`, then `npm run test:e2e` | Browser tests in installed Chrome, with six-digit codes looked up on this computer |
| `npm run introducer` | Runs the introducer on this computer, for trying codes with `npm run dev`. Run `npm --prefix introducer install` once first. |

After `build:test`, run `npm run build` again before publishing. The test build looks for the introducer on `localhost`.
Offline support, cameras and device pairing need HTTPS (or `localhost`).

## Put it online with AWS Amplify

Use **Amplify Hosting**, not the newer AWS Amplify. The newer one can't set security headers on a static site ([AWS docs](https://docs.aws.amazon.com/amplify/latest/userguide/custom-headers.html)).

- **From Git:** connect the repository. `amplify.yml` holds the build steps and `customHttp.yml` the security headers. If the build fails looking for `required-server-files.json`, Amplify has treated the site as server-rendered. Set the app's platform to `WEB`.
- **Without Git:** run `npm run build`, zip the contents of `out/` (not the folder itself), and upload the zip. It includes its own `customHttp.yml`.

In **Rewrites and redirects**, set `/<*>` to `/404.html` with type `404`, and remove any rule that sends every address to `/index.html`.

Security rules live in `scripts/policy.mjs`. Building writes them to `customHttp.yml` for Amplify and `out/_headers` for Cloudflare Pages and Netlify.

## Turn on six-digit codes

Codes are off until `site.config.json` has an introducer address. QR codes work without it.

1. In `introducer/wrangler.jsonc`, add your site's address to `ALLOWED_ORIGINS`, such as `https://example.com`.
2. In `introducer/`, run `npm install`, then `npx wrangler login` and `npm run deploy`. This needs a Cloudflare account.
3. Put the address it prints in `site.config.json`, then build and publish the site again.

## Layout

- `src/config/tools.ts` lists every tool. `src/features/tools/tool-view.tsx` connects each to its screen.
- `src/workers/` does the heavy work off the main thread. Each worker type has one job.
- `src/lib/signal.ts` packs a WebRTC handshake into a QR code. `src/features/transfer/peer.ts` runs the link.
- `introducer/` is the small Cloudflare service behind six-digit codes. It passes one message each way, then forgets both devices.
- `src/lib/` holds logic with no interface. It's covered by `tests/lib.test.ts`.
- `scripts/postbuild.mjs` writes each page's script policy and the service worker.

## Things to know

- QR pairing uses no STUN, TURN or signalling server, so both devices must be on the same network.
- Six-digit codes use the introducer and Cloudflare's STUN. There is no TURN, so some networks still block the connection.
- Codes can be guessed, so both people confirm three words before anything is shared. The first device commits to a random number before the words are worked out. Don't remove either step.
- `@jsquash/avif` is loaded from its single-threaded file on purpose. Its main entry hangs the bundler.
- The service worker returns fresh responses for worker scripts. Cached ones lose the settings after `#` and fail to start.
- The security policy also applies to HTML parsed by "Web page to text", so `<base>` has no effect there.
