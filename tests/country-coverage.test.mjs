import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFor } from '../src/data/sources.ts';
import { franceSourceCodeForTerritory, frenchCaribbeanSourceAt } from '../src/franceTerritories.ts';

test('French overseas drone-map areas resolve to the official France source', () => {
  const coveredLocations = [
    ['Cayenne, French Guiana', 4.94, -52.33],
    ['Pointe-à-Pitre, Guadeloupe', 16.24, -61.53],
    ['Fort-de-France, Martinique', 14.61, -61.08],
    ['Marigot, Saint-Martin', 18.07, -63.08],
    ['Saint-Pierre, Saint-Pierre and Miquelon', 46.78, -56.18],
    ['Mamoudzou, Mayotte', -12.78, 45.23],
    ['Saint-Denis, Réunion', -20.88, 55.45],
    ['Port-aux-Français, Kerguelen', -49.35, 70.22],
  ];
  for (const [label, lat, lng] of coveredLocations) {
    assert.equal(sourceFor(lat, lng)?.code, 'FR', `${label} should resolve to France's published overseas UAS layer`);
  }
});

test('Saint-Martin and Saint-Barthélemy points are not confused', () => {
  assert.equal(frenchCaribbeanSourceAt(18.07, -63.08), 'FR');
  assert.equal(frenchCaribbeanSourceAt(17.90, -62.84), 'BL');
  assert.equal(frenchCaribbeanSourceAt(18.40, -63.08), undefined);
});

test('French overseas reverse-geocoder codes normalize to the published France source', () => {
  for (const code of ['GF', 'GP', 'MQ', 'MF', 'RE', 'YT', 'PM', 'TF']) {
    assert.equal(franceSourceCodeForTerritory(code), 'FR', `${code} should map to France's published UAS layer`);
  }
  assert.equal(franceSourceCodeForTerritory('GY'), undefined);
});
