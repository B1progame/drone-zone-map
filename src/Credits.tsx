const credits: { name: string; what: string; licence: string; url: string }[] = [
  { name: 'Open-Meteo', what: 'Forecasts and place search', licence: 'CC BY 4.0', url: 'https://open-meteo.com/' },
  { name: 'RainViewer', what: 'Live precipitation radar', licence: 'Terms apply', url: 'https://www.rainviewer.com/' },
  { name: 'Esri World Imagery', what: 'Satellite basemap (Maxar, Earthstar Geographics)', licence: 'Esri terms', url: 'https://www.esri.com/' },
  { name: 'OpenFreeMap and OpenMapTiles', what: 'Street map', licence: 'ODbL, CC BY 4.0', url: 'https://openfreemap.org/' },
  { name: 'OpenStreetMap contributors', what: 'Map data', licence: 'ODbL', url: 'https://www.openstreetmap.org/copyright' },
  { name: 'Mapterhorn', what: 'Terrain elevation', licence: 'Open data', url: 'https://mapterhorn.com/' },
  { name: 'Natural Earth', what: 'Country borders', licence: 'Public domain', url: 'https://www.naturalearthdata.com/' },
  { name: 'MapLibre GL JS', what: 'Map engine', licence: 'BSD-3-Clause', url: 'https://maplibre.org/' },
  { name: 'DIPUL and DFS', what: 'German drone zones', licence: 'Official data', url: 'https://dipul.de/' },
  { name: 'ENAIRE', what: 'Spanish drone zones', licence: 'Official data', url: 'https://www.enaire.es/' },
  { name: 'FAA and Transport Canada', what: 'US and Canadian airspace', licence: 'Public data', url: 'https://www.faa.gov/' },
  { name: 'ANAC Portugal', what: 'Portuguese ED-269 zones', licence: 'Official data', url: 'https://www.anac.pt/' }
];

/** Every outside source the app uses, with its licence. Kept in one list so credit never drifts from what the code calls. */
export function Credits() {
  return <details className="hxCredits">
    <summary>Data sources and credits</summary>
    <ul>{credits.map(item => <li key={item.name}><a href={item.url} target="_blank" rel="noreferrer">{item.name}</a><span>{item.what}</span><small>{item.licence}</small></li>)}</ul>
    <p>Airspace shown for other countries comes from each authority's own site, linked from the map. Aeris is an independent project and is not affiliated with any of these services.</p>
  </details>;
}
