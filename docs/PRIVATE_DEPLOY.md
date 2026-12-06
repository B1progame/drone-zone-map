# Private site (Cloudflare Pages + Access)

The public site on GitHub Pages only carries openly licensed zones. A second, private build adds feeds
that may be viewed privately but must not be redistributed (Brazil, Japan, Taiwan, Woomera in Australia; Finland, Estonia, the Netherlands and Germany are already in the public app).
The private data is gitignored and never leaves your machine except to the protected Cloudflare site.

## One-time setup
1. Create a free Cloudflare account and run `npx wrangler login`.
2. Create the project once: `npx wrangler pages project create aeris-private --production-branch main`.
3. In the Cloudflare dashboard open **Zero Trust > Access > Applications > Add an application > Self-hosted**.
   Use the domain `aeris-private.pages.dev` (and `*.aeris-private.pages.dev` so preview links are covered),
   add a policy **Allow > Emails** listing exactly the people who may enter. Save.

## Each update
```powershell
npm run data:private     # download and build the private layers (cached in .private-cache/)
npm run deploy:private   # build and upload to Cloudflare Pages
```
Set `CF_PAGES_PROJECT` to use another project name. The deploy adds `noindex` headers and a `robots.txt`.

## Rules
- Never commit `public/data/zones/private/`, `src/data/private/` or `.private-cache/` (already gitignored).
- Only add people you trust: these feeds have no redistribution licence.

## Password gate (current setup)

The private site is a Cloudflare Worker with static assets (`wrangler.private.jsonc`, `worker/gate.js`).
Visitors see a sign-in page; a correct password sets a signed, HttpOnly, 7-day session cookie. Wrong guesses are slowed and limited.
Change the password (this also signs everyone out): `npx wrangler secret put GATE_PASSWORD --name aeris-private`.
Sign out: open `/__logout`.
