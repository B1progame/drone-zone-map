// Password gate for the private Aeris site. The password lives in the GATE_PASSWORD secret, never in the code.
const enc = new TextEncoder();
async function same(a, b) {
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}
const deny = (status, body) => new Response(body, { status, headers: { 'WWW-Authenticate': 'Basic realm="Aeris private", charset="UTF-8"', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' } });
export default {
  async fetch(request, env) {
    if (!env.GATE_PASSWORD) return new Response('Gate not configured', { status: 503 });
    const header = request.headers.get('Authorization') || '';
    if (header.startsWith('Basic ')) {
      let decoded = '';
      try { decoded = atob(header.slice(6)); } catch { /* invalid */ }
      const password = decoded.slice(decoded.indexOf(':') + 1);
      if (decoded.includes(':') && await same(password, env.GATE_PASSWORD)) return env.ASSETS.fetch(request);
    }
    return deny(401, 'Password required');
  }
};
