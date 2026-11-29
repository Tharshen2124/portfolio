// Screenshots the link-preview card (src/pages/[card].astro) into
// public/og-image.jpg. Start the dev server first: `astro dev --background`.
// macOS only: the PNG shot is turned into a JPEG with `sips`, about a quarter
// of the size (WhatsApp skips previews much over 300 KB).
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.env.OG_URL ?? 'http://localhost:4321/og-card';
const out = fileURLToPath(new URL('../public/og-image.jpg', import.meta.url));
const shot = join(tmpdir(), 'og-image.png');

const chrome = [
	process.env.CHROME_PATH,
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium',
].find((path) => path && existsSync(path));
if (!chrome) throw new Error('No Chrome found: set CHROME_PATH.');

const response = await fetch(url).catch(() => null);
if (!response?.ok) throw new Error(`${url} isn't up: run \`astro dev --background\` first.`);

execFileSync(
	chrome,
	[
		'--headless=new',
		'--hide-scrollbars',
		'--force-device-scale-factor=1',
		'--window-size=1200,630',
		// Time for the fonts to load before the shot.
		'--virtual-time-budget=4000',
		`--screenshot=${shot}`,
		url,
	],
	{ stdio: 'ignore' },
);
execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '88', shot, '--out', out], { stdio: 'ignore' });
rmSync(shot);
console.log(`Wrote ${out}`);
