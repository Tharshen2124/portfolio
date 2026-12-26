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
		// About 3 kB gzipped: cheaper in the page than as a request that holds up the first paint.
		inlineStylesheets: 'always',
	},
	integrations: [sitemap()],
	vite: {
		// The hero's figure loads Three.js (about 540 kB minified, 135 kB gzipped)
		// on its own, after the page has drawn, and only where WebGL can run.
		build: { chunkSizeWarningLimit: 600 },
	},
	// EB Garamond, a revival of Claude Garamont's 16th-century book type, for headings
	// and text alike. It's variable, so the upright and the italic are one file each.
	fonts: [
		{
			provider: fontProviders.google(),
			name: 'EB Garamond',
			cssVariable: '--font-book',
			weights: ['400 800'],
			// Italic only downloads where a write-up sets something in italics.
			styles: ['normal', 'italic'],
			subsets: ['latin'],
			fallbacks: ['Georgia', 'serif'],
		},
	],
});
