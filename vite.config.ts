import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

// Coverage numbers shown on the home page come from the real source registry, never from hand-typed text.
const registry: { status: string }[] = JSON.parse(readFileSync(new URL('./public/data/sources/countries.json', import.meta.url), 'utf8'));
const read = (file: string): any[] => { try { return JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')); } catch { return []; } };
const publicExtra = read('./src/data/extraZones.json');
const privateExtra = read('./src/data/private/extraZonesPrivate.json');
const isPrivate = privateExtra.length > 0 && process.env.AERIS_PUBLIC_BUILD !== '1';
const covered = new Set(registry.filter(item => item.status !== 'official_link_only').map((item: any) => item.countryCode));
for (const x of [...publicExtra, ...(isPrivate ? privateExtra : [])]) for (const c of (x.codes ?? [String(x.code).split('-')[0]])) covered.add(c);
const live = covered.size;
const handoff = registry.length - live;
const coverage = { live, handoff, none: 249 - registry.length };

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/drone-zone-map/' : '/',
  plugins: [react()],
  define: { __COVERED__: JSON.stringify([...covered].join(',')), __COVERAGE__: JSON.stringify(coverage), __PRIVATE__: JSON.stringify(isPrivate) },
  build: { target: 'es2022' }
});
