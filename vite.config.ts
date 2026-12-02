import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

// Coverage numbers shown on the home page come from the real source registry, never from hand-typed text.
const registry: { status: string }[] = JSON.parse(readFileSync(new URL('./public/data/sources/countries.json', import.meta.url), 'utf8'));
const live = registry.filter(item => item.status !== 'official_link_only').length;
const handoff = registry.length - live;
const coverage = { live, handoff, none: 249 - registry.length };

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/drone-zone-map/' : '/',
  plugins: [react()],
  define: { __COVERAGE__: JSON.stringify(coverage) },
  build: { target: 'es2022' }
});
