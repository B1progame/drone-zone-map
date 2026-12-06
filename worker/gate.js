// Password gate for the private Aeris site.
// The password lives in the GATE_PASSWORD secret, never in the code. A correct password sets a signed,
// HttpOnly session cookie; changing the secret signs everyone out.
const enc = new TextEncoder();
const COOKIE = 'aeris_session';
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const attempts = new Map(); // best-effort throttle per client, per isolate

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function sha(text) { return crypto.subtle.digest('SHA-256', enc.encode(text)); }
async function same(a, b) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}
async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', await sha(`${secret}:aeris-session`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
async function sign(secret, text) { return hex(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(text))); }
async function makeToken(secret) {
  const exp = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  return `${exp}.${await sign(secret, exp)}`;
}
async function validToken(secret, token) {
  const [exp, mac] = (token || '').split('.');
  if (!exp || !mac || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return same(mac, await sign(secret, exp));
}
const readCookie = (request, name) => (request.headers.get('Cookie') || '').split(';').map(c => c.trim()).find(c => c.startsWith(name + '='))?.slice(name.length + 1);

const SECURITY = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
};

function loginPage(error) {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="color-scheme" content="dark"><title>Aeris Private</title>
<style>
:root{--bg:#0b0c0f;--panel:#14161b;--line:#262a33;--text:#eef1f6;--muted:#8d95a3;--accent:#ffb84d;--on-accent:#1a1204;--danger:#ff6a7c;--font:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
*{box-sizing:border-box}html,body{margin:0;height:100%;overflow-x:clip}
body{font-family:var(--font);background:radial-gradient(1100px 600px at 50% -10%,#1a1710 0%,var(--bg) 62%) fixed;color:var(--text);display:grid;place-items:center;padding:max(20px,env(safe-area-inset-top)) 20px max(20px,env(safe-area-inset-bottom))}
main{width:min(400px,100%);display:grid;gap:22px;animation:rise .5s cubic-bezier(.2,.8,.2,1) both}
.mark{display:flex;align-items:center;gap:12px}
.mark .logo{width:44px;height:44px;overflow:visible}
.logo .a{stroke:#ffb84d;stroke-width:12;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:200;stroke-dashoffset:200;animation:draw .9s cubic-bezier(.4,0,.2,1) .15s forwards}
.logo .r{stroke:#ffb84d;stroke-opacity:.55;stroke-width:2.6;stroke-dasharray:240;stroke-dashoffset:240;animation:draw 1.1s cubic-bezier(.4,0,.2,1) .45s forwards}
.logo .k{transform-origin:104px 64px;opacity:0;animation:lock .45s cubic-bezier(.2,1.4,.4,1) 1.15s forwards}
.logo .k circle{fill:#0a0b0e;stroke:#ffb84d;stroke-width:2.4}.logo .k rect{fill:#ffb84d}.logo .k path{stroke:#ffb84d;stroke-width:2.2;stroke-linecap:round}
@keyframes draw{to{stroke-dashoffset:0}}
@keyframes lock{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:scale(1)}}
.mark b{font-size:20px;letter-spacing:-.01em;font-weight:650}
.mark span{margin-left:auto;font-size:12px;color:var(--on-accent);background:var(--accent);padding:4px 10px;border-radius:999px;font-weight:650}
form{background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.015));border:1px solid var(--line);border-radius:22px;padding:26px;display:grid;gap:16px;box-shadow:0 24px 60px rgba(0,0,0,.45)}
h1{margin:0;font-size:25px;letter-spacing:-.02em;line-height:1.15;font-weight:650}
p{margin:0;color:var(--muted);font-size:15px;line-height:1.45}
label{font-size:13px;color:var(--muted)}
.field{position:relative;display:grid;gap:8px}
input{width:100%;height:50px;padding:0 52px 0 16px;border-radius:14px;border:1px solid var(--line);background:#0e1014;color:var(--text);font:inherit;font-size:16px;outline:none;transition:border-color .15s,box-shadow .15s}
input:focus-visible{border-color:var(--accent);box-shadow:0 0 0 3px rgba(255,184,77,.22)}
.toggle{position:absolute;right:6px;bottom:6px;width:38px;height:38px;border:0;border-radius:10px;background:transparent;color:var(--muted);cursor:pointer;display:grid;place-items:center}
.toggle:hover{color:var(--text);background:rgba(255,255,255,.06)}
.toggle:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.go{height:50px;border:0;border-radius:14px;background:var(--accent);color:var(--on-accent);font:inherit;font-size:16px;font-weight:650;cursor:pointer;transition:transform .12s,filter .15s}
.go:hover{filter:brightness(1.06)}.go:active{transform:scale(.985)}
.go:focus-visible{outline:2px solid #fff;outline-offset:3px}
.err{color:var(--danger);font-size:14px;min-height:20px}
small{color:var(--muted);font-size:12.5px;text-align:center;line-height:1.5}

.aur{position:fixed;inset:-20%;z-index:-1;filter:blur(70px);opacity:.5;pointer-events:none}
.aur i{position:absolute;width:46vmax;height:46vmax;border-radius:50%;mix-blend-mode:screen}
.aur i:nth-child(1){left:4%;top:2%;background:radial-gradient(circle,#ffb84d,transparent 62%);animation:d1 9s ease-in-out infinite alternate}
.aur i:nth-child(2){right:0;top:30%;background:radial-gradient(circle,#9b7bff,transparent 62%);animation:d2 11s ease-in-out infinite alternate}
.aur i:nth-child(3){left:30%;bottom:-8%;background:radial-gradient(circle,#4fd1ff,transparent 62%);opacity:.65;animation:d1 13s ease-in-out infinite alternate-reverse}
.hero{display:grid;justify-items:center;gap:10px}
.hero svg{width:136px;height:auto;overflow:visible}
.pvOrb{stroke:url(#pvg);stroke-width:2.8;stroke-dasharray:240;stroke-dashoffset:240;animation:draw 1.1s cubic-bezier(.4,0,.2,1) forwards}
.pvOrb.o1{animation-delay:.5s;stroke-width:3.2}.pvOrb.o2{animation-delay:.75s;stroke-opacity:.6}.pvOrb.o3{animation-delay:1s;stroke-opacity:.35}
.pvA{stroke:url(#pva);stroke-width:12;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:200;stroke-dashoffset:200;animation:draw .95s cubic-bezier(.4,0,.2,1) .15s forwards;filter:drop-shadow(0 0 14px rgba(255,150,90,.5))}
.pvRip{stroke:url(#pvg);stroke-width:2;opacity:0;transform-origin:64px 64px;animation:rip 3.6s cubic-bezier(.2,.6,.3,1) 1.1s infinite}
.pvRip.r2{animation-delay:2.3s}
.pvLock{transform-origin:104px 64px;opacity:0;animation:lock .5s cubic-bezier(.2,1.5,.4,1) 1.5s forwards}
.pvLock circle{fill:#0a0b0e;stroke:#4fd1ff;stroke-width:2.4}.pvLock rect{fill:#ffb84d}.pvLock path{stroke:#ffb84d;stroke-width:2.2;stroke-linecap:round}
.pvShock{stroke:#4fd1ff;stroke-width:2;opacity:0;transform-origin:104px 64px;animation:shock .8s ease-out 1.6s forwards}
.word{display:flex;align-items:center;gap:10px}
.word b{font-size:30px;font-weight:650;letter-spacing:-.02em;background:linear-gradient(90deg,#fff4dc,#ffb84d 45%,#ff6a7c);-webkit-background-clip:text;background-clip:text;color:transparent}
.word span{font-size:12px;font-weight:650;color:#1a1204;background:linear-gradient(90deg,#ffb84d,#ff6a7c);padding:5px 10px;border-radius:999px}
form{animation:rise .6s cubic-bezier(.2,.8,.2,1) 1.2s both}
@keyframes draw{to{stroke-dashoffset:0}}
@keyframes rip{0%{opacity:.7;transform:scale(.5)}60%,100%{opacity:0;transform:scale(3.6)}}
@keyframes lock{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:scale(1)}}
@keyframes shock{0%{opacity:.9;transform:scale(1)}100%{opacity:0;transform:scale(3)}}
@keyframes d1{to{transform:translate(8vmax,6vmax) scale(1.15)}}
@keyframes d2{to{transform:translate(-8vmax,-4vmax) scale(1.2)}}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){main,form{animation:none}input,.go{transition:none}.pvOrb,.pvA{animation:none;stroke-dashoffset:0}.pvLock{animation:none;opacity:1}.pvRip,.pvShock,.aur i{animation:none}.pvRip,.pvShock{opacity:0}}
</style></head><body>
<main>
<div class="aur"><i></i><i></i><i></i></div>
<div class="hero"><svg viewBox="-24 -24 176 176" fill="none"><defs><linearGradient id="pvg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffb84d"/><stop offset=".5" stop-color="#ff6a7c"/><stop offset="1" stop-color="#9b7bff"/></linearGradient><linearGradient id="pva" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4dc"/><stop offset=".55" stop-color="#ffb84d"/><stop offset="1" stop-color="#ff6a7c"/></linearGradient></defs><circle class="pvRip r1" cx="64" cy="64" r="20"/><circle class="pvRip r2" cx="64" cy="64" r="20"/><ellipse class="pvOrb o3" cx="64" cy="74" rx="44" ry="14" transform="rotate(106 64 74)"/><ellipse class="pvOrb o2" cx="64" cy="74" rx="44" ry="14" transform="rotate(46 64 74)"/><ellipse class="pvOrb o1" cx="64" cy="74" rx="44" ry="14" transform="rotate(-14 64 74)"/><path class="pvA" d="M30 100 64 26 98 100"/><circle class="pvShock" cx="104" cy="64" r="15"/><g class="pvLock"><circle cx="104" cy="64" r="15"/><rect x="97.5" y="63" width="13" height="10" rx="2.4"/><path d="M100.2 63v-3.2a3.8 3.8 0 0 1 7.6 0V63"/></g></svg><div class="word"><b>Aeris</b><span>Private</span></div></div>
<form method="post" action="/__login" autocomplete="on">
<div><h1>Enter your password</h1><p>This copy of Aeris includes extra layers that are not public.</p></div>
<div class="field"><label for="pw">Password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" autofocus required aria-describedby="err">
<button class="toggle" type="button" aria-label="Show password" aria-pressed="false" id="tg"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
<div class="err" id="err" role="alert">${error ? 'That password is not correct. Try again.' : ''}</div>
<button class="go" type="submit">Open Aeris</button>
</form>
<small>Access is limited to people the owner has shared the password with.</small>
</main>
<script>
const pw=document.getElementById('pw'),tg=document.getElementById('tg');
tg.addEventListener('click',()=>{const show=pw.type==='password';pw.type=show?'text':'password';tg.setAttribute('aria-pressed',String(show));tg.setAttribute('aria-label',show?'Hide password':'Show password')});
</script></body></html>`;
  return new Response(body, { status: error ? 401 : 200, headers: { ...SECURITY, 'Content-Type': 'text/html; charset=utf-8' } });
}

export default {
  async fetch(request, env) {
    if (!env.GATE_PASSWORD) return new Response('Gate not configured', { status: 503, headers: SECURITY });
    const url = new URL(request.url);

    if (url.pathname === '/__logout') {
      return new Response(null, { status: 303, headers: { ...SECURITY, Location: '/', 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict` } });
    }

    if (url.pathname === '/__login' && request.method === 'POST') {
      const client = request.headers.get('CF-Connecting-IP') || 'unknown';
      const now = Date.now(), recent = (attempts.get(client) || []).filter(t => now - t < 15 * 60 * 1000);
      if (recent.length >= 8) return new Response('Too many attempts. Try again later.', { status: 429, headers: { ...SECURITY, 'Retry-After': '900' } });
      let password = '';
      try { password = String((await request.formData()).get('password') || ''); } catch { /* bad body */ }
      if (password && await same(password, env.GATE_PASSWORD)) {
        attempts.delete(client);
        return new Response(null, { status: 303, headers: { ...SECURITY, Location: '/', 'Set-Cookie': `${COOKIE}=${await makeToken(env.GATE_PASSWORD)}; Path=/; Max-Age=${SESSION_SECONDS}; Secure; HttpOnly; SameSite=Strict` } });
      }
      recent.push(now); attempts.set(client, recent);
      await new Promise(r => setTimeout(r, 700));
      return loginPage(true);
    }

    // Home-screen icons and manifest are fetched without the cookie; they hold only the logo.
    if (request.method === 'GET' && /^\/(icons\/private-[\w-]+\.png|manifest-private\.webmanifest|favicon-private\.svg)$/.test(url.pathname)) {
      return env.ASSETS.fetch(request);
    }

    if (await validToken(env.GATE_PASSWORD, readCookie(request, COOKIE))) {
      const res = await env.ASSETS.fetch(request);
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries({ 'X-Robots-Tag': SECURITY['X-Robots-Tag'], 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Strict-Transport-Security': SECURITY['Strict-Transport-Security'] })) out.headers.set(k, v);
      out.headers.set('Cache-Control', url.pathname.startsWith('/assets/') ? 'private, max-age=31536000, immutable' : url.pathname.startsWith('/data/') ? 'private, max-age=3600' : 'private, no-cache');
      return out;
    }

    const wantsPage = request.method === 'GET' && (request.headers.get('Accept') || '').includes('text/html');
    return wantsPage ? loginPage(false) : new Response('Sign in required', { status: 401, headers: SECURITY });
  }
};
