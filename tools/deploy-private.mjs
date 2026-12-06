// Uploads the local build (with gitignored private data) behind a password gate; the password is the GATE_PASSWORD secret.
// Put the project behind Cloudflare Access so only listed emails can open it. See docs/PRIVATE_DEPLOY.md.
import {writeFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const project=process.env.CF_PAGES_PROJECT||'aeris-private';
if(!existsSync('public/data/zones/private')){console.error('No private data found. Run: npm run data:private');process.exit(1)}
writeFileSync('dist/_headers','/*\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n');
writeFileSync('dist/robots.txt','User-agent: *\nDisallow: /\n');
const r=spawnSync('npx',['--yes','wrangler','deploy','-c','wrangler.private.jsonc','--name',project],{stdio:'inherit',shell:true});
process.exit(r.status??1);
