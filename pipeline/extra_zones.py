"""Download an open zone feed, normalise it and register it in src/data/extraZones.json.

Usage: python pipeline/extra_zones.py CODE "Country" "Authority" FEED_URL FORMAT KIND LICENCE LICENCE_URL OFFICIAL_URL

FORMAT is geojson, arcgis or wfs. Only data whose licence allows redistribution may be added.
Original properties are kept under _orig; the app reads name, type, lower, upper, message and sev.
"""
import json, re, sys, urllib.parse, urllib.request, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'data' / 'zones' / 'extra'
MANIFEST = ROOT / 'src' / 'data' / 'extraZones.json'
UA = {'User-Agent': 'Mozilla/5.0 (Aeris data build)'}

def get(url, timeout=90):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout).read()

def fetch(feed, fmt):
    if fmt == 'geojson':
        return json.loads(get(feed))
    if fmt == 'wfs':
        return json.loads(get(feed))
    if fmt == 'arcgis':
        feats, offset = [], 0
        base = feed.split('?')[0].rstrip('/')
        if not base.endswith('/query'): base += '/query'
        while True:
            q = urllib.parse.urlencode({'where': '1=1', 'outFields': '*', 'outSR': 4326, 'f': 'geojson', 'resultOffset': offset, 'resultRecordCount': 1000})
            page = json.loads(get(base + '?' + q))
            got = page.get('features', [])
            feats += got
            if len(got) < 1 or not page.get('exceededTransferLimit') and len(got) < 1000: break
            offset += len(got)
            if offset > 50000: break
        return {'type': 'FeatureCollection', 'features': feats}
    raise SystemExit('unsupported format ' + fmt)

def first(p, keys):
    low = {k.lower(): v for k, v in p.items()}
    for k in keys:
        v = low.get(k.lower())
        if v not in (None, '', ' ') and not isinstance(v, (dict, list)):
            return str(v).strip()
    return None

def sev(text):
    t = text.lower()
    if re.search(r'prohibit|forbid|no.?fly|danger|restrict|verbot|sperr|interdit|prohib|zakaz|zak', t): return 'blocked'
    if re.search(r'authori|permis|approval|ctr|tma|atz|control|airport|aerodrome|aeropuerto|aeroport', t): return 'authorization'
    if re.search(r'condition|limit|advis|caution', t): return 'conditional'
    return 'warning'

def rnd(c, n=5):
    return [round(c[0], n), round(c[1], n)] if isinstance(c[0], (int, float)) else [rnd(x, n) for x in c]

def normalise(data, kind):
    out = []
    for i, f in enumerate(data.get('features', [])):
        g = f.get('geometry')
        if not g or g.get('type') not in ('Polygon', 'MultiPolygon'): continue
        p = f.get('properties') or {}
        name = first(p, ['name', 'designation', 'nom', 'ident', 'identifier', 'title', 'zone_name', 'nombre', 'naam', 'nazwa', 'nazev', 'callsign', 'airspace_name', 'txtname', 'id']) or next((str(v) for v in p.values() if isinstance(v, str) and v.strip()), f'Zone {i+1}')
        typ = first(p, ['type', 'class', 'category', 'typ', 'restriction', 'zone_type', 'kind', 'airspace_class', 'classification', 'zonetype', 'codetype']) or kind
        lower = first(p, ['lower', 'lower_limit', 'lowerlimit', 'floor', 'min_alt', 'altitude_min', 'lowerlimitvalue'])
        upper = first(p, ['upper', 'upper_limit', 'upperlimit', 'ceiling', 'max_alt', 'altitude_max', 'upperlimitvalue'])
        msg = first(p, ['message', 'remarks', 'description', 'comment', 'info', 'restrictionconditions', 'opmerking'])
        out.append({'type': 'Feature', 'geometry': {'type': g['type'], 'coordinates': rnd(g['coordinates'])},
                    'properties': {'id': f"{i}", 'name': name[:120], 'type': typ[:80], 'lower': lower, 'upper': upper, 'message': (msg or '')[:400] or None, 'sev': sev(f'{typ} {name}')}})
    return out

def bounds(feats):
    xs, ys = [], []
    def walk(c):
        if isinstance(c[0], (int, float)): xs.append(c[0]); ys.append(c[1])
        else:
            for x in c: walk(x)
    for f in feats: walk(f['geometry']['coordinates'])
    return [round(min(xs), 2), round(min(ys), 2), round(max(xs), 2), round(max(ys), 2)]

def main(a):
    code, country, authority, feed, fmt, kind, lic, licurl, official = a[:9]
    feats = normalise(fetch(feed, fmt), kind)
    if not feats: raise SystemExit(f'{code}: no polygon features')
    OUT.mkdir(parents=True, exist_ok=True)
    fn = f'{code}.geojson'
    (OUT / fn).write_text(json.dumps({'type': 'FeatureCollection', 'features': feats}, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8')) if MANIFEST.exists() else []
    manifest = [m for m in manifest if m['code'] != code]
    manifest.append({'code': code, 'name': country, 'source': authority, 'url': official, 'file': fn, 'bounds': bounds(feats), 'kind': kind, 'licence': lic, 'licenceUrl': licurl, 'updated': datetime.date.today().isoformat(), 'feed': feed})
    MANIFEST.write_text(json.dumps(sorted(manifest, key=lambda m: m['code']), indent=1, ensure_ascii=False), encoding='utf-8')
    print(code, len(feats), 'features', (OUT / fn).stat().st_size // 1024, 'KB')

if __name__ == '__main__':
    main(sys.argv[1:])
