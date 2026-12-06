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

def register(code, country, authority, feats, kind, official, feed, lic='Private use only', codes=None):
    ez.OUT.mkdir(parents=True, exist_ok=True); ez.MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    fn = f'{code}.geojson'
    (ez.OUT / fn).write_text(json.dumps({'type': 'FeatureCollection', 'features': feats}, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    m = json.loads(ez.MANIFEST.read_text(encoding='utf-8')) if ez.MANIFEST.exists() else []
    m = [x for x in m if x['code'] != code]
    m.append({'code': code, 'name': country, 'source': authority, 'url': official, 'file': fn, 'bounds': ez.bounds(feats), 'kind': kind, 'licence': lic, 'licenceUrl': official, 'updated': datetime.date.today().isoformat(), 'feed': feed, **({'codes': codes} if codes else {})})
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
    register('AU-WPA', 'Australia (Woomera)', 'Dept. for Infrastructure and Transport (SA)', [x for x in fs if x['geometry']], 'Prohibited area', 'https://www.dptiapps.com.au/', 'WoomeraProhibitedArea_kml.zip', 'CC BY 3.0 AU', ['AU'])

def taiwan():
    idx = dl('https://www.caa.gov.tw/FileAtt.ashx?lang=1&id=25064', 'tw.csv').read_text(encoding='utf-8-sig').splitlines()[1:]
    ids, label = [], {}
    for ln in idx:
        m = re.search(r'id=(\d+)', ln)
        if m and int(m.group(1)) not in ids: ids.append(int(m.group(1))); label[int(m.group(1))] = ln.split(',')[0].strip()
    fs = []
    for i in ids[:40]:
        try: txt = dl(f'https://www.caa.gov.tw/FileAtt.ashx?lang=1&id={i}', f'tw{i}.kml').read_text(encoding='utf-8')
        except Exception: continue
        for pm in re.findall(r'<Placemark[ >].*?</Placemark>', txt, re.S):
            nm = re.search(r'<name>(.*?)</name>', pm, re.S); nm = re.sub(r'<.*?>|\s+', ' ', nm.group(1)).strip() if nm else 'Restricted area'
            if re.fullmatch(r'\d*', nm): nm = 'Restricted area ' + label.get(i, 'Taipei FIR')
            for r in kml_rings(pm):
                g = simp_geom({'type': 'Polygon', 'coordinates': [r]}, 0.0005)
                if g and not any(f['properties']['name'] == nm and f['geometry'] == g for f in fs): fs.append(feat(len(fs), nm, 'Restricted area', g, 'blocked'))
    register('TW', 'Taiwan', 'Civil Aeronautics Administration', fs, 'Restricted areas (Taipei FIR, 2018 data)', 'https://www.caa.gov.tw/', 'caa.gov.tw FileAtt 25064', 'Taiwan Open Government Data License v1.0')

def nz():
    import urllib.parse
    feed = 'https://services1.arcgis.com/3JjYDyG3oajxU6HO/ArcGIS/rest/services/DOC_CMS_Air_Access_Zones/FeatureServer/0'
    pubf = []
    for ft in arcgis_pages(feed, 0.001, size=1000):
        pr = ft.get('properties') or {}
        zone = str(pr.get('CMS_AIRZONE') or '').title()
        if zone.lower() in ('', 'green') or not ft.get('geometry'): continue
        g = simp_geom(ft['geometry'], 0.0008)
        if not g: continue
        g['coordinates'] = ez.rnd(g['coordinates'], 4)
        area = str(pr.get('CMS_AREA') or 'New Zealand').strip()
        sev = 'blocked' if zone.lower() == 'red' else 'warning'
        pubf.append({'type': 'Feature', 'geometry': g, 'properties': {'id': str(len(pubf)), 'name': f'{area}: {zone} access zone', 'type': 'Aircraft access zones on conservation land', 'lower': None, 'upper': None, 'message': f'DOC aircraft access zone: {zone}. Check the Department of Conservation access rules before flying here.', 'sev': sev}})
    out = ez.ROOT / 'public' / 'data' / 'zones' / 'extra' / 'NZ.geojson'
    out.write_text(json.dumps({'type': 'FeatureCollection', 'features': pubf}, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    man = ez.ROOT / 'src' / 'data' / 'extraZones.json'
    m = json.loads(man.read_text(encoding='utf-8'))
    for x in m:
        if x['code'] == 'NZ': x['bounds'] = ez.bounds(pubf)
    man.write_text(json.dumps(m, indent=1, ensure_ascii=False), encoding='utf-8')
    print('NZ', len(pubf), 'features', out.stat().st_size // 1024, 'KB', flush=True)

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

EUROPE = [
 ('BG', 'Bulgaria', 'BULATSA / CAA Bulgaria', 'https://uas.caa.bg/api/common/GvaMap/ExportZonesJson', 'ed269', 'https://uas.caa.bg/'),
 ('LV', 'Latvia', 'LGS / CAA Latvia', 'https://drz.lv/api/v1/export-history/UASZoneVersion', 'ed269', 'https://drz.lv/'),
 ('AT', 'Austria', 'Austro Control', 'https://utm.dronespace.at/avm/utm/uas.geojson', 'geojson', 'https://map.dronespace.at/'),
 ('CY', 'Cyprus', 'DCA Cyprus', 'https://drones.gov.cy/wp-content/uploads/2025/05/CYP_GeoZones_06_05_25.json', 'ed269', 'https://drones.gov.cy/'),
]

def generic(code, country, authority, feed, fmt, official, kind='Drone zones', tol=0.0001):
    raw = ez.fetch(feed, fmt)
    if code == 'CR':
        for ft in raw['features']: ft['properties']['name'] = 'RPAS regulated zone, map sheet ' + str(ft['properties'].get('NOM_HOJ'))
    feats = ez.normalise(raw, kind)
    out = []
    for f in feats:
        g = simp_geom(f['geometry'], tol)
        if g:
            g['coordinates'] = ez.rnd(g['coordinates'], 5)
            f['geometry'] = g; f['properties']['id'] = str(len(out)); out.append(f)
    if not out: raise SystemExit(f'{code}: no polygons')
    register(code, country, authority, out, kind, official, feed)

def europe():
    for row in EUROPE:
        try: generic(*row)
        except BaseException as e: print(row[0], 'failed:', e)

OPENAIP = {'AU':'Australia','JP':'Japan','CN':'China','HK':'Hong Kong','MY':'Malaysia','TH':'Thailand','PH':'Philippines','ID':'Indonesia','IN':'India','AE':'United Arab Emirates','SA':'Saudi Arabia','IL':'Israel','TR':'Turkey','QA':'Qatar','ZA':'South Africa','KE':'Kenya','MA':'Morocco','RW':'Rwanda','MU':'Mauritius','LK':'Sri Lanka','NP':'Nepal','PK':'Pakistan','LA':'Laos','MM':'Myanmar','MN':'Mongolia','KZ':'Kazakhstan','UZ':'Uzbekistan','BH':'Bahrain','OM':'Oman','IR':'Iran','TN':'Tunisia','DZ':'Algeria','NA':'Namibia','BW':'Botswana','MZ':'Mozambique','SN':'Senegal','CM':'Cameroon','MG':'Madagascar','PG':'Papua New Guinea','PF':'French Polynesia','NC':'New Caledonia','VU':'Vanuatu','MV':'Maldives','BN':'Brunei','TL':'Timor-Leste','LY':'Libya','AO':'Angola','IT':'Italy','BE':'Belgium','HR':'Croatia','BA':'Bosnia and Herzegovina','RS':'Serbia','MK':'North Macedonia','AL':'Albania','GR':'Greece','PL':'Poland','CZ':'Czechia','RO':'Romania','HU':'Hungary','LT':'Lithuania','EE':'Estonia','MD':'Moldova','IS':'Iceland','MT':'Malta','BY':'Belarus','MX':'Mexico','CL':'Chile','CO':'Colombia','UY':'Uruguay','PY':'Paraguay','VE':'Venezuela','AZ':'Azerbaijan','GE':'Georgia','AM':'Armenia','TJ':'Tajikistan','AF':'Afghanistan','SC':'Seychelles','US':'United States','CA':'Canada','AR':'Argentina','BF':'Burkina Faso','BJ':'Benin','CF':'Central African Republic','CG':'Congo','DJ':'Djibouti','GA':'Gabon','GQ':'Equatorial Guinea','GW':'Guinea-Bissau','GY':'Guyana','KM':'Comoros','ML':'Mali','MR':'Mauritania','MW':'Malawi','SO':'Somalia','SS':'South Sudan','TD':'Chad','TG':'Togo','TM':'Turkmenistan','CW':'Curacao','FO':'Faroe Islands','GL':'Greenland','GG':'Guernsey','JE':'Jersey','IM':'Isle of Man','PR':'Puerto Rico'}
# OpenAIP airspace type codes kept: restricted, danger, prohibited, CTR, protected, ATZ-style zones, heli traffic zones, TFR
ASP_TYPES = {1: ('Restricted airspace', 'blocked'), 2: ('Danger area', 'blocked'), 3: ('Prohibited airspace', 'blocked'), 4: ('Control zone (CTR)', 'authorization'), 8: ('Aerodrome traffic zone', 'authorization'), 14: ('Protected area', 'authorization'), 15: ('Helicopter traffic zone', 'authorization'), 26: ('Temporary flight restriction', 'blocked')}
UNITS = {0: 'm', 1: 'ft', 6: 'FL'}
DATUM = {0: 'AGL', 1: 'AMSL', 2: ''}

def lim(v):
    if not v: return None
    return f"{v.get('value')} {UNITS.get(v.get('unit'), '')} {DATUM.get(v.get('referenceDatum'), '')}".strip()

def openaip(taken, only=None):
    for cc, country in OPENAIP.items():
        if only and cc not in only: continue
        try:
            d = json.loads(dl(f'https://s3.openaip.net/openaip-system-exports/{cc.lower()}_asp.geojson', f'asp_{cc}.json').read_bytes())
            fs = []
            for ft in d['features']:
                p = ft.get('properties') or {}; t = p.get('type'); g = ft.get('geometry')
                if t not in ASP_TYPES or not g or g['type'] not in ('Polygon', 'MultiPolygon'): continue
                low = p.get('lowerLimit') or {}
                if low.get('value', 0) not in (0, None) and low.get('referenceDatum') != 0: continue  # only zones that reach the ground
                g = simp_geom(g, 0.0015 if cc in ('US', 'CA') else 0.0005)
                if not g: continue
                g['coordinates'] = ez.rnd(g['coordinates'], 4)
                label, sev = ASP_TYPES[t]
                fs.append(feat(len(fs), p.get('name') or label, label, g, sev, None, lim(p.get('lowerLimit')), lim(p.get('upperLimit'))))
            if fs: register(f'{cc}-ASP', country, 'OpenAIP community airspace data', fs, 'Airspace (restricted, danger, prohibited, control zones)', 'https://www.openaip.net/', f'openaip {cc.lower()}_asp', 'CC BY-NC 4.0 (private, non-commercial use)', None if cc in taken else [cc])
        except BaseException as e: print(cc, 'asp failed:', e)

def hongkong():
    d = json.loads(dl('https://esua.cad.gov.hk/web/droneMap/getData', 'hk.json').read_bytes())['data']
    fs = []
    for fc in d['rfzFeatures']:
        for ft in json.loads(fc)['features']:
            g = ft.get('geometry')
            if not g or g['type'] not in ('Polygon', 'MultiPolygon'): continue
            g = {'type': g['type'], 'coordinates': ez.rnd(g['coordinates'], 6)}
            g = simp_geom(g, 0.0002)
            if not g: continue
            p = ft.get('properties') or {}
            fs.append(feat(len(fs), str(p.get('name') or p.get('Name') or 'Restricted flying zone'), 'Restricted flying zone', g, 'blocked'))
    register('HK', 'Hong Kong', 'Civil Aviation Department', fs, 'Restricted flying zones', 'https://esua.cad.gov.hk/', 'esua.cad.gov.hk droneMap getData', 'No licence stated (private use)', ['HK'])

def nsw():
    feats = arcgis_pages('https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Planning/Protection/MapServer/6', 0, size=1000)
    fs = []
    for ft in feats:
        g = ft.get('geometry')
        if not g or g['type'] not in ('Polygon', 'MultiPolygon'): continue
        g = simp_geom(g, 0.0003)
        if not g: continue
        g['coordinates'] = ez.rnd(g['coordinates'], 4); pr = ft.get('properties') or {}
        lga = str(pr.get('LGA_NAME') or '').title()
        hh = f"Planning height limit {pr.get('MINIMUM_HEIGHT')} to {pr.get('MAXIMUM_HEIGHT')} m AHD." if pr.get('MAXIMUM_HEIGHT') is not None else None
        fs.append(feat(len(fs), f"Obstacle limitation surface, {lga}" if lga else 'Obstacle limitation surface', 'Airport protection surface', g, 'authorization', hh))
    register('AU-NSW', 'Australia (New South Wales)', 'NSW Planning', fs, 'Airport protection surfaces', 'https://www.planning.nsw.gov.au/', 'NSW Planning Protection MapServer/6', 'CC BY 3.0 AU')

AMERICAS = [
 ('US-SUA', 'United States (FAA special use airspace)', 'FAA', 'https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/Special_Use_Airspace/FeatureServer/0', 'arcgis', 'https://www.faa.gov/', 'Special use airspace (prohibited, restricted, warning, alert)', 0.0008),
 ('US-TFR', 'United States (defense TFR areas)', 'FAA', 'https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/National_Defense_Airspace_TFR_Areas/FeatureServer/0', 'arcgis', 'https://www.faa.gov/', 'National defense airspace restrictions', 0.0008),
 ('US-PRO', 'United States (prohibited areas)', 'FAA', 'https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/Prohibited_Areas/FeatureServer/0', 'arcgis', 'https://www.faa.gov/', 'Prohibited areas', 0.0008),
 ('US-NPS', 'United States (national parks)', 'National Park Service', 'https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/National_Park_Service_Boundaries/FeatureServer/0', 'arcgis', 'https://www.nps.gov/', 'National park units (drones prohibited)', 0.002),
 ('US-FWS', 'United States (wildlife refuges)', 'US Fish and Wildlife Service', 'https://services.arcgis.com/QVENGdaPbd4LUkLV/arcgis/rest/services/National_Wildlife_Refuge_System_Boundaries/FeatureServer/0', 'arcgis', 'https://www.fws.gov/', 'National wildlife refuges (drones restricted)', 0.002),
 ('US-DOD', 'United States (military bases)', 'DoD / BTS', 'https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_Military_Bases/FeatureServer/0', 'arcgis', 'https://www.bts.gov/', 'Military installations', 0.001),
 ('US-WILD', 'United States (national wilderness areas)', 'US Forest Service', 'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_Wilderness_01/MapServer/0', 'arcgis', 'https://data.fs.usda.gov/geodata/', 'Wilderness areas (aircraft and drones prohibited)', 0.004),
 ('US-BLM-NM', 'United States (BLM monuments and conservation areas)', 'Bureau of Land Management', 'https://gis.blm.gov/arcgis/rest/services/lands/BLM_Natl_NLCS_NM_NCA_poly/MapServer/0', 'arcgis', 'https://www.blm.gov/', 'National monuments and conservation areas', 0.004),
 ('US-BLM-WLD', 'United States (BLM wilderness)', 'Bureau of Land Management', 'https://gis.blm.gov/arcgis/rest/services/lands/BLM_Natl_NLCS_WLD_WSA/MapServer/0', 'arcgis', 'https://www.blm.gov/', 'Wilderness areas (drones prohibited)', 0.004),
 ('CA-AB', 'Canada (Alberta parks)', 'Alberta Parks', 'https://geospatial.alberta.ca/titan/rest/services/boundary/parks_protected_areas_alberta/FeatureServer/0', 'arcgis', 'https://www.albertaparks.ca/', 'Provincial parks and protected areas', 0.004),
 ('MX-ANP', 'Mexico (federal protected areas)', 'CONANP', 'https://services2.arcgis.com/C8EMgrsFcRFL6LrL/arcgis/rest/services/CONAMP_Federal_Protected_Areas_in_Mexico_2026/FeatureServer/1', 'arcgis', 'https://www.gob.mx/conanp', 'Federal protected natural areas', 0.004),
 ('US-PARKS', 'United States (state and large local parks)', 'Esri USA Parks', 'https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Parks/FeatureServer/0', 'arcgis', 'https://www.arcgis.com/', 'State, county and city parks over 3 sq mi (check local rules)', 0.004),
 ('CA-NP', 'Canada (national parks)', 'Parks Canada', 'https://services.arcgis.com/wjcPoefzjpzCgffS/arcgis/rest/services/Canada_National_Parks/FeatureServer/0', 'arcgis', 'https://parks.canada.ca/', 'National parks (drones prohibited)', 0.004),
 ('CA-BC', 'Canada (British Columbia parks)', 'BC Parks', 'https://openmaps.gov.bc.ca/geo/pub/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=pub:WHSE_TANTALIS.TA_PARK_ECORES_PA_SVW&outputFormat=application/json&srsName=EPSG:4326', 'geojson', 'https://bcparks.ca/', 'Provincial parks and protected areas', 0.002),
 ('AR-AP', 'Argentina (protected areas)', 'IGN Argentina', 'https://wms.ign.gob.ar/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=ign:area_protegida&outputFormat=application/json', 'geojson', 'https://www.ign.gob.ar/', 'Protected natural areas', 0.003),
 ('PE-ANP', 'Peru (protected areas)', 'SERNANP', 'https://geoservicios.sernanp.gob.pe/arcgis/rest/services/servicios_ogc/peru_sernanp_0102/MapServer/0', 'arcgis', 'https://www.gob.pe/sernanp', 'Protected natural areas', 0.003),
 ('CR', 'Costa Rica', 'DGAC / owner of ArcGIS layer', 'https://services.arcgis.com/LjCtRQt1uf8M6LGR/arcgis/rest/services/Mapa_de_espacios_regulados_o_restringidos_para_la_operaci%C3%B3n_de_RPAS_en_Costa_Rica_WFL1/FeatureServer/0', 'arcgis', 'https://www.dgac.go.cr/', 'RPAS regulated or restricted spaces', 0.0003),
]

def americas(only=None):
    for code, country, authority, feed, fmt, official, kind, tol in AMERICAS:
        if only and code not in only: continue
        try:
            generic(code, country, authority, feed, fmt, official, kind, tol)
            m = json.loads(ez.MANIFEST.read_text(encoding='utf-8'))
            for x in m:
                if x['code'] == code: x['licence'] = 'Private use (see source terms)'
            ez.MANIFEST.write_text(json.dumps(m, indent=1, ensure_ascii=False), encoding='utf-8')
        except BaseException as e: print(code, 'failed:', e)

def arcgis_pages(base, tol, size=100):
    import urllib.parse
    out, off = [], 0
    while True:
        q = urllib.parse.urlencode({'where': '1=1', 'outFields': '*', 'outSR': 4326, 'f': 'geojson', 'resultOffset': off, 'resultRecordCount': size})
        page = json.loads(ez.get(base + '/query?' + q))
        got = page.get('features', [])
        out += got
        if len(got) < size: break
        off += len(got)
    return out

def ontario():
    fs = []
    for ft in arcgis_pages('https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open03/MapServer/4', 0.002):
        g = simp_geom(ft['geometry'], 0.002) if ft.get('geometry') else None
        if not g: continue
        g['coordinates'] = ez.rnd(g['coordinates'], 4)
        p = ft.get('properties') or {}
        nm = next((str(p[k]) for k in p if 'name' in k.lower() and p[k]), 'Provincial park')
        fs.append(feat(len(fs), nm, 'Provincial park', g, 'authorization'))
    register('CA-ON', 'Canada (Ontario provincial parks)', 'Ontario Parks', fs, 'Provincial parks', 'https://www.ontarioparks.com/', 'LIO Open Data MapServer/4', 'Open Government Licence - Ontario')

def argentina_military():
    d = json.loads(ez.get('https://wms.ign.gob.ar/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=ign:instalacion_militar_SU001&outputFormat=application/json'))
    fs = []
    for ft in d['features']:
        g = ft.get('geometry')
        if not g or g['type'] != 'Point': continue
        p = ft.get('properties') or {}
        fs.append(feat(len(fs), str(p.get('fna') or p.get('gna') or p.get('nam') or ('Instalacion militar ' + str(p.get('gid', len(fs))))), 'Military installation (about 500 m around the point)', {'type': 'Polygon', 'coordinates': ez.rnd(ez.circle(g['coordinates'][0], g['coordinates'][1], 500, 24), 5)}, 'blocked', 'Position is a point; the 500 m radius is an approximation, not an official boundary.'))
    register('AR-MIL', 'Argentina (military installations)', 'IGN Argentina', fs, 'Military installations (approximate)', 'https://www.ign.gob.ar/', 'IGN WFS instalacion_militar_SU001', 'Ley 27.275 free reuse')

def kml_zone(code, country, authority, kml_text, official, feed, tol=0.0004):
    fs = []
    for pm in re.findall(r'<Placemark[ >].*?</Placemark>', kml_text, re.S):
        nm = re.search(r'<name>(.*?)</name>', pm, re.S); nm = re.sub(r'<.*?>|\s+', ' ', nm.group(1)).strip() if nm else 'UAS zone'
        ds = re.search(r'<description>(.*?)</description>', pm, re.S)
        if re.fullmatch(r'\d+', nm) and ds:
            m2 = re.search(r'Naziv</td>\s*<td[^>]*>(.*?)</td>', ds.group(1), re.S) or re.search(r'Naziv\W+(\w[^<]{1,80})', ds.group(1))
            if m2: nm = re.sub(r'<.*?>|\s+', ' ', m2.group(1)).strip()
            else: nm = 'UAS zone ' + nm
        ds = re.sub(r'<.*?>|\s+', ' ', re.sub(r'<!\[CDATA\[|\]\]>', '', ds.group(1))).strip()[:300] if ds else None
        for r in kml_rings(pm):
            g = simp_geom({'type': 'Polygon', 'coordinates': [r]}, tol)
            if g: g['coordinates'] = ez.rnd(g['coordinates'], 5); fs.append(feat(len(fs), nm, 'UAS geographical zone', g, 'authorization', ds))
    register(code, country, authority, fs, 'UAS geographical zones', official, feed)

def slovakia():
    z = dl('https://letectvo.nsat.sk/wp-content/uploads/sites/2/2026/09/Aktu%C3%A1lne-17.09.2026.zip', 'sk.zip')
    with zipfile.ZipFile(z) as zf: kml_zone('SK', 'Slovakia', 'Dopravny urad / NSAT', zf.read(zf.namelist()[0]).decode('utf-8'), 'https://letectvo.nsat.sk/', 'Aktualne.kml')

def slovenia():
    z = dl('https://www.caa.si/upload/editor/file/filef72ffaa1afe7b46.zip', 'si.zip')
    import io
    with zipfile.ZipFile(z) as zf: kmz = zf.read(zf.namelist()[0])
    with zipfile.ZipFile(io.BytesIO(kmz)) as k: kml_zone('SI', 'Slovenia', 'CAA Slovenia', k.read([n for n in k.namelist() if n.endswith('.kml')][0]).decode('utf-8'), 'https://www.caa.si/', 'UAS Geo zones May 2026.kmz')

def czechia():
    import ijson
    path = dl('https://aim.rlp.cz/data/uas/2026_11_26/actual/ed_318_a1_a2_all.json', 'cz.json')
    fs, seen = [], set()
    with open(path, 'rb') as f:
        import codecs
        if f.read(3) != codecs.BOM_UTF8: f.seek(0)
        for ft in ijson.items(f, 'features.item', use_float=True):
            g = ft.get('geometry')
            if not g or g.get('type') not in ('Polygon', 'MultiPolygon'): continue
            g = simp_geom(g, 0.0015)
            if not g: continue
            g['coordinates'] = ez.rnd(g['coordinates'], 3)
            xs, ys = [], []
            def walk(c):
                if isinstance(c[0], (int, float)): xs.append(c[0]); ys.append(c[1])
                else:
                    for q in c: walk(q)
            walk(g['coordinates'])
            x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
            if x1 - x0 < 0.004 and y1 - y0 < 0.004:  # tiny zone: keep as its bounding box
                g = {'type': 'Polygon', 'coordinates': [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]}
            key = (round(x0, 3), round(x1, 3), round(y0, 3), round(y1, 3))
            if key in seen: continue
            seen.add(key)
            p = ft.get('properties') or {}; go = p.get('geoObject') or {}
            fs.append({'type': 'Feature', 'geometry': g, 'properties': {'name': str(go.get('name') or p.get('name') or 'Zone')[:60], 'type': str(go.get('function') or p.get('restriction') or 'Zone')[:40], 'sev': 'authorization'}})
    register('CZ', 'Czechia', 'RLP / DroneMap', fs, 'Drone zones', 'https://aim.rlp.cz/', 'ed_318_a1_a2_all.json', 'Personal use only')

GOV = 'US federal government work (public domain)'
PUBLIC_OK = {
 'US-SUA': (GOV, 'https://www.usa.gov/government-works', 0.004), 'US-TFR': (GOV, 'https://www.usa.gov/government-works', 0.004), 'US-PRO': (GOV, 'https://www.usa.gov/government-works', 0.004),
 'US-NPS': (GOV, 'https://www.usa.gov/government-works', 0.004), 'US-FWS': (GOV, 'https://www.usa.gov/government-works', 0.006), 'US-DOD': (GOV, 'https://www.usa.gov/government-works', 0.003),
 'CA-NP': ('Open Government Licence - Canada', 'https://open.canada.ca/en/open-government-licence-canada', 0.006),
 'CA-BC': ('Open Government Licence - British Columbia', 'https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc', 0.004),
 'CA-ON': ('Open Government Licence - Ontario', 'https://www.ontario.ca/page/open-government-licence-ontario', 0.004),
 'AU-WPA': ('CC BY 3.0 AU', 'https://creativecommons.org/licenses/by/3.0/au/', 0), 'AU-NSW': ('CC BY 3.0 AU', 'https://creativecommons.org/licenses/by/3.0/au/', 0),
 'JP': ('Public Data License 1.0 (CC BY compatible)', 'https://www.digital.go.jp/resources/open_data/public_data_license_v1.0', 0.0008),
 'TW': ('Taiwan Open Government Data License 1.0', 'https://data.gov.tw/license', 0),
}

def promote_public():
    """Entries with an explicit open licence move from the private set into the public build."""
    pub_dir = ez.ROOT / 'public' / 'data' / 'zones' / 'extra'; pub_man = ez.ROOT / 'src' / 'data' / 'extraZones.json'
    priv = json.loads(ez.MANIFEST.read_text(encoding='utf-8')); pub = json.loads(pub_man.read_text(encoding='utf-8'))
    keep = []
    for x in priv:
        if x['code'] not in PUBLIC_OK: keep.append(x); continue
        lic, url, tol = PUBLIC_OK[x['code']]
        src = ez.OUT / x['file']; data = json.loads(src.read_text(encoding='utf-8'))
        if tol:
            for f in data['features']:
                g = simp_geom(f['geometry'], tol)
                if g: g['coordinates'] = ez.rnd(g['coordinates'], 4); f['geometry'] = g
            data['features'] = [f for f in data['features'] if f['geometry']]
        pub_dir.mkdir(parents=True, exist_ok=True)
        (pub_dir / x['file']).write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
        src.unlink()
        pub = [y for y in pub if y['code'] != x['code']]
        pub.append({**x, 'licence': lic, 'licenceUrl': url, 'bounds': ez.bounds(data['features'])})
        print('public:', x['code'], (pub_dir / x['file']).stat().st_size // 1024, 'KB')
    pub_man.write_text(json.dumps(sorted(pub, key=lambda m: m['code']), indent=1, ensure_ascii=False), encoding='utf-8')
    ez.MANIFEST.write_text(json.dumps(keep, indent=1, ensure_ascii=False), encoding='utf-8')

if __name__ == '__main__':
    a = sys.argv[1:]
    if 'only' in a: americas([x for x in a if x != 'only']); sys.exit(0)
    for step in (() if ('openaip-only' in a or 'only' in a) else (brazil, woomera, taiwan, japan, nz, europe, hongkong, nsw, americas, ontario, argentina_military, slovakia, slovenia)):
        try: step()
        except Exception as e: print(step.__name__, 'failed:', e)
    taken = {x['code'] for x in json.loads(ez.MANIFEST.read_text(encoding='utf-8'))} | {'NZ'}
    openaip(taken, [x for x in a if len(x) == 2 and x.isupper()] or None)
    promote_public()
