import re
"""Download an open zone feed, normalise it and register it in src/data/extraZones.json.

Usage: python pipeline/extra_zones.py CODE "Country" "Authority" FEED_URL FORMAT KIND LICENCE LICENCE_URL OFFICIAL_URL

FORMAT is geojson, arcgis or wfs. Only data whose licence allows redistribution may be added.
Original properties are kept under _orig; the app reads name, type, lower, upper, message and sev.
"""
import json, re, sys, urllib.parse, urllib.request, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PRIVATE = bool(__import__('os').environ.get('AERIS_PRIVATE'))
OUT = ROOT / 'public' / 'data' / 'zones' / ('private' if PRIVATE else 'extra')
MANIFEST = ROOT / 'src' / 'data' / ('private/extraZonesPrivate.json' if PRIVATE else 'extraZones.json')
UA = {'User-Agent': 'Mozilla/5.0 (Aeris data build)'}

def get(url, timeout=90):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout).read()

def fetch(feed, fmt):
    if fmt == 'geojson':
        return json.loads(get(feed))
    if fmt == 'ed269':
        return ed269(json.loads(get(feed)))
    if fmt == 'wfs':
        return json.loads(get(feed))
    if fmt == 'arcgis':
        feats, offset = [], 0
        base = feed.split('?')[0].rstrip('/')
        if not base.endswith('/query'): base += '/query'
        while True:
            q = urllib.parse.urlencode({'where': __import__('os').environ.get('AERIS_WHERE', '1=1'), 'outFields': '*', 'outSR': 4326, 'f': 'geojson', 'resultOffset': offset, 'resultRecordCount': PAGE})
            page = json.loads(get(base + '?' + q))
            got = page.get('features', [])
            feats += got
            if len(got) < 1 or not page.get('exceededTransferLimit') and len(got) < PAGE: break
            offset += len(got)
            if offset > 50000: break
        return {'type': 'FeatureCollection', 'features': feats}
    raise SystemExit('unsupported format ' + fmt)

def circle(lng, lat, r, n=48):
    import math
    dl = r / (111320 * max(math.cos(math.radians(lat)), 0.01))
    dt = r / 110540
    return [[[lng + dl * math.cos(2 * math.pi * k / n), lat + dt * math.sin(2 * math.pi * k / n)] for k in range(n + 1)]]

PAGE = int(__import__('os').environ.get('AERIS_PAGE', '1000'))

def ed269(d):
    """EUROCAE ED-269 UAS geographical zone JSON -> GeoJSON features."""
    out = []
    for z in d.get('features') or d.get('UASZoneList') or []:
        z = z.get('properties', z) if isinstance(z, dict) else z
        for g in z.get('geometry', []) or []:
            h = g.get('horizontalProjection') or {}
            if h.get('type') == 'Circle':
                c = h.get('center'); coords = circle(c[0], c[1], float(h.get('radius', 0)))
            elif h.get('type') == 'Polygon': coords = h['coordinates']
            else: continue
            u = (g.get('uomDimensions') or 'm').lower()
            fm = lambda v: None if v is None else f'{v} {u} {g.get("upperVerticalReference", "")}'.strip()
            out.append({'type': 'Feature', 'geometry': {'type': 'Polygon', 'coordinates': coords},
                        'properties': {'name': z.get('name') or z.get('identifier'), 'type': z.get('restriction') or z.get('type'),
                                       'lower': fm(g.get('lowerLimit')), 'upper': fm(g.get('upperLimit')),
                                       'message': z.get('message') or z.get('otherReasonInfo') or ', '.join(z.get('reason') or []) or None}})
    return {'type': 'FeatureCollection', 'features': out}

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
        name = first(p, ['name', 'nca_name', 'nlcs_name', 'label', 'wildernessname', 'sitename', 'featurename', 'fna', 'nam', 'gna', 'unit_name', 'unitname', 'parkname', 'park_name', 'nomb_ap', 'nombre_anp', 'nom_anp', 'anp_nomb', 'name_e', 'prot_name', 'designation', 'nom', 'ident', 'identifier', 'title', 'zone_name', 'nombre', 'naam', 'nazwa', 'nazev', 'callsign', 'airspace_name', 'txtname', 'id']) or next((str(v) for v in p.values() if isinstance(v, str) and v.strip()), f'Zone {i+1}')
        typ = first(p, ['type', 'class', 'category', 'typ', 'restriction', 'zone_type', 'kind', 'airspace_class', 'classification', 'zonetype', 'codetype']) or kind
        lower = first(p, ['lower', 'lower_limit', 'lowerlimit', 'floor', 'min_alt', 'altitude_min', 'lowerlimitvalue'])
        upper = first(p, ['upper', 'upper_limit', 'upperlimit', 'ceiling', 'max_alt', 'altitude_max', 'upperlimitvalue'])
        msg = first(p, ['message', 'remarks', 'description', 'comment', 'info', 'restrictionconditions', 'opmerking'])
        if (msg or '') == 'Systemzone' and re.search(r'Au(ß|ss)erhalb|Zus(ä|a)tzliche|freiwillig|outside|additional|voluntary', name, re.I): continue  # country-wide system layers just tint the whole country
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
    if max(xs) - min(xs) > 200:  # a world-wide ring or the Aleutians would force the file to load everywhere
        xs.sort(); k = max(1, len(xs) // 200); xs = xs[k:-k]
    return [round(min(xs), 2), round(min(ys), 2), round(max(xs), 2), round(max(ys), 2)]

def main(a):
    code, country, authority, feed, fmt, kind, lic, licurl, official = a[:9]
    feats = normalise(fetch(feed, fmt), kind)
    if not feats: raise SystemExit(f'{code}: no polygon features')
    OUT.mkdir(parents=True, exist_ok=True); MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    fn = f'{code}.geojson'
    (OUT / fn).write_text(json.dumps({'type': 'FeatureCollection', 'features': feats}, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8')) if MANIFEST.exists() else []
    manifest = [m for m in manifest if m['code'] != code]
    manifest.append({'code': code, 'name': country, 'source': authority, 'url': official, 'file': fn, 'bounds': bounds(feats), 'kind': kind, 'licence': lic, 'licenceUrl': licurl, 'updated': datetime.date.today().isoformat(), 'feed': feed})
    MANIFEST.write_text(json.dumps(sorted(manifest, key=lambda m: m['code']), indent=1, ensure_ascii=False), encoding='utf-8')
    print(code, len(feats), 'features', (OUT / fn).stat().st_size // 1024, 'KB')

if __name__ == '__main__':
    main(sys.argv[1:])
