"""Build the private, local-only zone layers (never committed; see .gitignore).

Run: python pipeline/private_build.py [--no-hesse] [--hesse-file PATH]
Downloads each source into .private-cache/, simplifies big ones and writes
public/data/zones/private/*.geojson plus src/data/private/extraZonesPrivate.json.
Only run this for data you are allowed to view privately; the output stays off GitHub.
"""
import os, sys, re, json, math, zipfile, datetime, pathlib, urllib.request
os.environ['AERIS_PRIVATE'] = '1'
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import extra_zones as ez

CACHE = ez.ROOT / '.private-cache'

def dl(url, name, headers=None):
    CACHE.mkdir(exist_ok=True)
    f = CACHE / name
    if not f.exists() or f.stat().st_size == 0:
        req = urllib.request.Request(url, headers={**ez.UA, **(headers or {})})
        with urllib.request.urlopen(req, timeout=300) as r, open(f, 'wb') as out:
            while True:
                b = r.read(1 << 20)
                if not b: break
                out.write(b)
    return f

def dp(pts, tol):
    if len(pts) < 5: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1; L = dx * dx + dy * dy
        best, idx = 0, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            d = math.hypot(x - x1, y - y1) if L == 0 else abs(dy * (x - x1) - dx * (y - y1)) / math.sqrt(L)
            if d > best: best, idx = d, i
        if best > tol and idx > 0:
            keep[idx] = True; stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]

def simp_geom(g, tol):
    if g['type'] == 'Polygon':
        rs = []
        for r in g['coordinates']:
            s = dp(r, tol)
            rs.append(s if len(s) >= 4 else None)
        if not rs or rs[0] is None: return None
        return {'type': 'Polygon', 'coordinates': [r for r in rs if r]}
    if g['type'] == 'MultiPolygon':
        polys = [p['coordinates'] for p in (simp_geom({'type': 'Polygon', 'coordinates': c}, tol) for c in g['coordinates']) if p]
        return {'type': 'MultiPolygon', 'coordinates': polys} if polys else None

def register(code, country, authority, feats, kind, official, feed, lic='Private use only'):
    ez.OUT.mkdir(parents=True, exist_ok=True); ez.MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    fn = f'{code}.geojson'
    (ez.OUT / fn).write_text(json.dumps({'type': 'FeatureCollection', 'features': feats}, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    m = json.loads(ez.MANIFEST.read_text(encoding='utf-8')) if ez.MANIFEST.exists() else []
    m = [x for x in m if x['code'] != code]
    m.append({'code': code, 'name': country, 'source': authority, 'url': official, 'file': fn, 'bounds': ez.bounds(feats), 'kind': kind, 'licence': lic, 'licenceUrl': official, 'updated': datetime.date.today().isoformat(), 'feed': feed})
    ez.MANIFEST.write_text(json.dumps(sorted(m, key=lambda x: x['code']), indent=1, ensure_ascii=False), encoding='utf-8')
    print(code, len(feats), 'features', (ez.OUT / fn).stat().st_size // 1024, 'KB', flush=True)

def feat(i, name, typ, g, sev, msg=None, lower=None, upper=None):
    return {'type': 'Feature', 'geometry': g, 'properties': {'id': str(i), 'name': name[:120], 'type': typ, 'lower': lower, 'upper': upper, 'message': msg, 'sev': sev}}

def kml_rings(text):
    out = []
    for m in re.finditer(r'<(Polygon|LineString)>.*?<coordinates>(.*?)</coordinates>', text, re.S):
        pts = [tuple(float(v) for v in c.split(',')[:2]) for c in m.group(2).split() if ',' in c]
        if len(pts) < 3: continue
        if pts[0] != pts[-1]:
            if math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) > 0.02: continue
            pts.append(pts[0])
        out.append([list(p) for p in pts])
    return out

def feeds_via_pipeline():
    ez.main(['FI', 'Finland', 'Traficom', 'https://eservices.traficom.fi/Ilmatilasovellus/api/uas-reservations/json?lang=fi', 'ed269', 'Drone zones', 'Private use only', 'https://www.traficom.fi/', 'https://www.traficom.fi/en/transport/aviation/drones'])
    ez.main(['EE', 'Estonia', 'EANS', 'https://utm.eans.ee/avm/utm/uas.geojson', 'geojson', 'Drone zones', 'Private use only', 'https://utm.eans.ee/', 'https://utm.eans.ee/'])
    ez.main(['NL', 'Netherlands', 'I&W / ILT', 'https://www.nieuwsienw.nl/api/documents/downloadfile?sectionid=178144&fileid=1841851&forcedownload=true', 'ed269', 'Drone zones', 'Private use only', 'https://www.nieuwsienw.nl/', 'https://www.nieuwsienw.nl/'])

def brazil():
    fs = []
    for t, lab, sev in (('eac_r', 'Restricted area', 'blocked'), ('eac_p', 'Prohibited area', 'blocked'), ('eac_d', 'Danger area', 'authorization')):
        d = json.loads(dl(f'https://geoaisweb.decea.mil.br/geoserver/wfs?service=WFS&version=1.0.0&request=GetFeature&typeName=ICA:{t}&outputFormat=application/json', f'br_{t}.json').read_bytes())
        for f in ez.normalise(d, lab):
            f['properties'].update(type=lab, sev=sev, id=str(len(fs))); fs.append(f)
    register('BR', 'Brazil', 'DECEA', fs, 'Restricted, prohibited and danger areas', 'https://geoaisweb.decea.mil.br/', 'geoaisweb.decea.mil.br WFS')

def hamburg():
    z = dl('https://geodienste.hamburg.de/download?url=https://geodienste.hamburg.de/HH_WFS_Drohnenflugverbotszonen&f=json', 'hh.zip')
    fs = []
    with zipfile.ZipFile(z) as zf:
        for n in sorted(zf.namelist()):
            if not n.endswith('EPSG_4326.json'): continue
            label = 'Hospital helipad' if 'hubschrauber' in n else 'Airfield'
            for ft in json.loads(zf.read(n))['features']:
                g = ft.get('geometry')
                if g and g['type'] in ('Polygon', 'MultiPolygon'):
                    fs.append(feat(len(fs), label, f'{label} no-fly buffer', {'type': g['type'], 'coordinates': ez.rnd(g['coordinates'])}, 'blocked'))
    register('DE-HH', 'Germany (Hamburg)', 'Polizei Hamburg', fs, 'Drone no-fly zones', 'https://geodienste.hamburg.de/', 'HH_WFS_Drohnenflugverbotszonen', 'Datenlizenz Deutschland Namensnennung 2.0')

def woomera():
    z = dl('https://www.dptiapps.com.au/dataportal/WoomeraProhibitedArea_kml.zip', 'wo.zip')
    with zipfile.ZipFile(z) as zf:
        txt = zf.read('WoomeraProhibitedArea_GDA2020.kml').decode('utf-8')
    fs = [feat(k, 'Woomera Prohibited Area', 'Prohibited area', simp_geom({'type': 'Polygon', 'coordinates': [r]}, 0.002), 'blocked') for k, r in enumerate(kml_rings(txt))]
    register('AU-WPA', 'Australia (Woomera)', 'Dept. for Infrastructure and Transport (SA)', [x for x in fs if x['geometry']], 'Prohibited area', 'https://www.dptiapps.com.au/', 'WoomeraProhibitedArea_kml.zip', 'CC BY 3.0 AU')

def taiwan():
    idx = dl('https://www.caa.gov.tw/FileAtt.ashx?lang=1&id=25064', 'tw.csv').read_text(encoding='utf-8-sig').splitlines()[1:]
    ids = []
    for ln in idx:
        m = re.search(r'id=(\d+)', ln)
        if m and int(m.group(1)) not in ids: ids.append(int(m.group(1)))
    fs = []
    for i in ids[:40]:
        try: txt = dl(f'https://www.caa.gov.tw/FileAtt.ashx?lang=1&id={i}', f'tw{i}.kml').read_text(encoding='utf-8')
        except Exception: continue
        for pm in re.findall(r'<Placemark>.*?</Placemark>', txt, re.S):
            nm = re.search(r'<name>(.*?)</name>', pm, re.S); nm = re.sub(r'<.*?>|\s+', ' ', nm.group(1)).strip() if nm else 'Restricted area'
            for r in kml_rings(pm):
                g = simp_geom({'type': 'Polygon', 'coordinates': [r]}, 0.0005)
                if g and not any(f['properties']['name'] == nm and f['geometry'] == g for f in fs): fs.append(feat(len(fs), nm, 'Restricted area', g, 'blocked'))
    register('TW', 'Taiwan', 'Civil Aeronautics Administration', fs, 'Restricted areas (Taipei FIR, 2018 data)', 'https://www.caa.gov.tw/', 'caa.gov.tw FileAtt 25064', 'Taiwan Open Government Data License v1.0')

def japan():
    z = dl('https://nlftp.mlit.go.jp/ksj/gml/data/A16/A16-15/A16-15_GML.zip', 'jp.zip')
    with zipfile.ZipFile(z) as zf:
        d = json.loads(zf.read('A16-15_GML/A16-15_00_DID.geojson').decode('utf-8'))
    fs = []
    for ft in d['features']:
        g = simp_geom(ft['geometry'], 0.0004)
        if not g: continue
        g['coordinates'] = ez.rnd(g['coordinates'], 4)
        fs.append(feat(len(fs), str(ft['properties'].get('市町村名称', 'DID')), 'Densely inhabited district (flight permission required)', g, 'authorization'))
    register('JP', 'Japan', 'MLIT', fs, 'Densely inhabited districts', 'https://nlftp.mlit.go.jp/', 'A16-15_GML.zip', 'Public Data License 1.0')

def hesse(path=None):
    """Hesse (DFS, CC BY 4.0): ~173k shapes in a 900 MB file, simplified into one small layer."""
    import ijson
    path = path or dl('https://mobilithek.info/mdp-api/files/aux/754735329706938368/uas_geozones_fairport_model%20%281%29.json', 'he.json', {'Accept': 'application/octet-stream'})
    fs = []
    with open(path, 'rb') as f:
        for ft in ijson.items(f, 'features.item', use_float=True):
            if ft.get('@type') != 'UASZone' or not ft.get('geometry'): continue
            g = simp_geom(ft['geometry'], 0.0006)
            if not g: continue
            g['coordinates'] = ez.rnd(g['coordinates'], 4)
            go = (ft.get('properties') or {}).get('geoObject') or {}
            fn = go.get('function') or 'Zone'
            fs.append({'type': 'Feature', 'geometry': g, 'properties': {'name': (go.get('name') or fn)[:60], 'type': fn[:40], 'sev': 'authorization'}})
    register('DE-HE', 'Germany (Hesse)', 'DFS Deutsche Flugsicherung', fs, 'Drone zones', 'https://www.dfs.de/', 'mobilithek.info (DFS geozones)', 'CC BY 4.0')

if __name__ == '__main__':
    a = sys.argv[1:]
    for step in (feeds_via_pipeline, brazil, hamburg, woomera, taiwan, japan):
        try: step()
        except Exception as e: print(step.__name__, 'failed:', e)
    if '--no-hesse' not in a:
        hesse(a[a.index('--hesse-file') + 1] if '--hesse-file' in a else None)
