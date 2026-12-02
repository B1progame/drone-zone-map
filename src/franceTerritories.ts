const FRANCE_UAS_COVERAGE: Array<[south: number, north: number, west: number, east: number]> = [
  [2.0, 6.0, -55.0, -51.0],       // French Guiana
  [15.7, 16.7, -62.0, -60.8],     // Guadeloupe
  [14.3, 15.2, -61.4, -60.6],     // Martinique
  [17.9, 18.2, -63.2, -62.8],     // Saint-Martin (French part)
  [46.6, 47.3, -56.7, -55.8],     // Saint-Pierre and Miquelon
  [-13.2, -12.5, 44.8, 45.6],     // Mayotte
  [-21.6, -20.7, 55.1, 56.0],     // Réunion
  [-50.5, -48.0, 68.0, 71.0],     // Kerguelen
  [-46.8, -45.2, 49.8, 53.0],     // Crozet
  [-39.0, -36.5, 75.5, 78.8],     // Saint-Paul and Amsterdam
  [-16.3, -15.4, 53.8, 55.2],     // Tromelin
];

const FRENCH_OVERSEAS_CODES = new Set(['GF', 'GP', 'MQ', 'MF', 'RE', 'YT', 'PM', 'TF']);

export function isFranceUasCoveragePoint(lat: number, lng: number): boolean {
  const metropolitanFrance = lat >= 41 && lat < 51.25 && lng >= -5.5 && lng <= 10
    && !(lat >= 49.4 && lat <= 49.75 && lng >= -2.7 && lng <= -2.1);
  return metropolitanFrance || FRANCE_UAS_COVERAGE.some(([south, north, west, east]) =>
    lat >= south && lat <= north && lng >= west && lng <= east,
  );
}

export function franceSourceCodeForTerritory(countryCode: string): 'FR' | undefined {
  return FRENCH_OVERSEAS_CODES.has(countryCode.trim().toUpperCase()) ? 'FR' : undefined;
}

export function frenchCaribbeanSourceAt(lat: number, lng: number): 'BL' | 'FR' | undefined {
  if (lat >= 17.87 && lat <= 17.99 && lng >= -62.96 && lng <= -62.76) return 'BL';
  if (lat >= 17.98 && lat <= 18.16 && lng >= -63.18 && lng <= -62.88) return 'FR';
  return undefined;
}
