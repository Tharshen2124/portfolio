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
	// A pair from Fontshare (fontshare.com/pairs): Boska Medium for headings over
	// Switzer Regular for text. Both are variable, so each style is one file.
	fonts: [
		{
			provider: fontProviders.fontshare(),
			name: 'Boska',
			cssVariable: '--font-heading',
			weights: ['200 900'],
			styles: ['normal'],
			fallbacks: ['Georgia', 'serif'],
		},
		{
			provider: fontProviders.fontshare(),
			name: 'Switzer',
			cssVariable: '--font-body',
			weights: ['100 900'],
			// Italic only downloads where a write-up sets something in italics.
			styles: ['normal', 'italic'],
			fallbacks: ['system-ui', 'sans-serif'],
		},
	],
});
