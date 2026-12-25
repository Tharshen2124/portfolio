// Screenshots the home page's hero into src/assets/og-image.jpg, the link-preview
// card, laid out side by side with big text so it reads at thumbnail size. Start the dev server first: `astro dev --background`.
//
// Drives headless Chrome over the DevTools protocol so it can ask for reduced
// motion (the figure is drawn in place, with no rise), wait until the figure
// has drawn, and hide the site header and Astro's dev toolbar before the shot.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.env.OG_URL ?? 'http://localhost:4321/';
const out = fileURLToPath(new URL('../src/assets/og-image.jpg', import.meta.url));
const port = 9333;

const chrome = [
	process.env.CHROME_PATH,
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium',
].find((path) => path && existsSync(path));
if (!chrome) throw new Error('No Chrome found: set CHROME_PATH.');

const response = await fetch(url).catch(() => null);
if (!response?.ok) throw new Error(`${url} isn't up: run \`astro dev --background\` first.`);

const profile = mkdtempSync(join(tmpdir(), 'og-image-'));
const browser = spawn(
	chrome,
	[
		'--headless=new',
		`--remote-debugging-port=${port}`,
		`--user-data-dir=${profile}`,
		// WebGL for the figure, drawn on the CPU so it works with no GPU.
		'--use-angle=swiftshader',
		'--enable-unsafe-swiftshader',
		'--hide-scrollbars',
		'--no-first-run',
		'about:blank',
	],
	{ stdio: 'ignore' },
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
	let target;
	for (let i = 0; i < 50 && !target; i++) {
		target = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })
			.then((r) => r.json())
			.catch(() => sleep(200));
	}
	if (!target) throw new Error('Chrome did not start.');

	const socket = new WebSocket(target.webSocketDebuggerUrl);
	await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
	let id = 0;
	const pending = new Map();
	socket.addEventListener('message', ({ data }) => {
		const message = JSON.parse(data);
		pending.get(message.id)?.(message.result);
		pending.delete(message.id);
	});
	const send = (method, params = {}) =>
		new Promise((resolve) => {
			pending.set(++id, resolve);
			socket.send(JSON.stringify({ id, method, params }));
		});
	const evaluate = async (expression) =>
		(await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;

	await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
	await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
	await send('Page.navigate', { url });

	let state;
	for (let i = 0; i < 60 && state !== 'ready' && state !== 'fallback'; i++) {
		await sleep(250);
		state = await evaluate(`document.querySelector('[data-figure]')?.dataset.state`);
	}
	if (state !== 'ready') console.warn(`The figure is "${state}", not drawn in 3D; shooting it anyway.`);
	// The card is the hero alone, its text on the left and the figure on the right,
	// with only the first sentence of the line under the title.
	// The figure re-frames itself when its host changes size.
	await evaluate(`(() => {
		const style = document.createElement('style');
		style.textContent = '.site-header { display: none !important; } .hero { margin-top: 0 !important; min-height: 100svh !important; }'
			+ '.hero .figure { inset: -180px -60px 0 540px; }'
			+ '.hero .hello { inset: 0 auto 0 72px; width: 640px; height: 100%; padding: 0; align-items: flex-start; justify-content: center; text-align: left; }'
			+ '.hero .hello-title { max-width: none; font-size: 112px; }'
			+ '.hero .hello-lede { max-width: 520px; margin-top: 32px; font-size: 42px; line-height: 1.25; }';
		document.head.append(style);
		const lede = document.querySelector('.hello-lede');
		lede.textContent = lede.textContent.trim().split('. ')[0];
	})()`);
	await evaluate(`document.fonts.ready.then(() => document.querySelector('astro-dev-toolbar')?.remove())`);
	await sleep(800);

	const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
	writeFileSync(out, Buffer.from(data, 'base64'));
	socket.close();
	console.log(`Wrote ${out}`);
} finally {
	browser.kill();
	await sleep(300);
	rmSync(profile, { recursive: true, force: true });
}
