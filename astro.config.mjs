import { defineConfig } from 'astro/config';

// Static output. On GitHub Pages the workflow sets SITE_URL and BASE_PATH (the repository name),
// so the same project runs at "/" locally and under "/<repo>/" when published.
export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL || 'http://localhost:4321',
  base: process.env.BASE_PATH || '/',
  build: { assets: 'assets' },
  devToolbar: { enabled: false },
  server: { port: 4321 },
});
