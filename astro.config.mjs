// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { site } from './src/data/site';

// https://astro.build/config
export default defineConfig({
	site: site.url,
	// Build `experience.html` rather than `experience/index.html` so Cloudflare's
	// auto-trailing-slash serves `/experience` with no redirect, matching our links.
	trailingSlash: 'never',
	build: {
		format: 'file',
	},
	integrations: [sitemap()],
	vite: {
		// The hero's figure loads Three.js (about 540 kB minified, 135 kB gzipped)
		// on its own, after the page has drawn, and only where WebGL can run.
		build: { chunkSizeWarningLimit: 600 },
	},
	fonts: [
		{
			// The site's face: the hero's title and everything after it.
			provider: fontProviders.fontsource(),
			name: 'Geist',
			cssVariable: '--font-display',
			weights: ['100 900'],
			styles: ['normal'],
			subsets: ['latin'],
			fallbacks: ['system-ui', 'sans-serif'],
		},
	],
});
