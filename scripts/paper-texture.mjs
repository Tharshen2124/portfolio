/**
 * Draws the site's paper background: `npm run paper-texture`.
 *
 * Two seamless tiles, which site.css multiplies together:
 *   paper-tone.webp   the sheet's cream with slow, blotchy ageing. Shown very
 *                     large, so its repeat never lines up with the grain's.
 *   paper-grain.webp  the tooth of the sheet: fine grain, pulp and stray fibres.
 *
 * Together they average out to --bg, so the text contrast noted in site.css holds.
 */
import sharp from 'sharp';

const BG = [248, 241, 224];
const GRAIN_MEAN = 0.978;
const out = (name) => new URL(`../src/assets/${name}`, import.meta.url).pathname;

// A seeded generator, so a rerun gives the same sheet.
let seed = 1887;
const random = () => {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Smooth noise that wraps at the tile's edges, `cells` bumps across, roughly -1 to 1. */
function noise(size, cellsX, cellsY = cellsX) {
	const grid = Float32Array.from({ length: cellsX * cellsY }, () => random() * 2 - 1);
	const ease = (t) => t * t * (3 - 2 * t);
	const field = new Float32Array(size * size);
	for (let y = 0; y < size; y++) {
		const gy = (y / size) * cellsY;
		const y0 = Math.floor(gy);
		const ty = ease(gy - y0);
		const rowA = (y0 % cellsY) * cellsX;
		const rowB = ((y0 + 1) % cellsY) * cellsX;
		for (let x = 0; x < size; x++) {
			const gx = (x / size) * cellsX;
			const x0 = Math.floor(gx);
			const tx = ease(gx - x0);
			const a = x0 % cellsX;
			const b = (x0 + 1) % cellsX;
			const top = grid[rowA + a] * (1 - tx) + grid[rowA + b] * tx;
			const bottom = grid[rowB + a] * (1 - tx) + grid[rowB + b] * tx;
			field[y * size + x] = top * (1 - ty) + bottom * ty;
		}
	}
	return field;
}

/** Adds up [field, weight] layers. */
const blend = (size, layers) =>
	Float32Array.from({ length: size * size }, (_, i) => layers.reduce((sum, [f, w]) => sum + f[i] * w, 0));

/** Shifts a field so it averages to zero. */
function centre(field) {
	const mean = field.reduce((a, b) => a + b, 0) / field.length;
	return field.map((v) => v - mean);
}

/** Draws short curved hairs into a field, wrapping at the edges. */
function fibres(field, size, count, strength) {
	for (let n = 0; n < count; n++) {
		let x = random() * size;
		let y = random() * size;
		let angle = random() * Math.PI * 2;
		const bend = (random() - 0.5) * 0.09;
		const length = 12 + random() * 46;
		const depth = strength * (0.35 + random() * 0.65) * (random() < 0.6 ? -1 : 1);
		for (let step = 0; step < length; step++) {
			const fade = Math.sin((step / length) * Math.PI);
			const x0 = Math.floor(x);
			const y0 = Math.floor(y);
			for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
				const cover = Math.abs(1 - dx - (x - x0)) * Math.abs(1 - dy - (y - y0));
				field[((y0 + dy + size) % size) * size + ((x0 + dx + size) % size)] += depth * fade * cover;
			}
			x += Math.cos(angle);
			y += Math.sin(angle);
			angle += bend;
		}
	}
}

async function save(name, size, quality, colour) {
	const data = Buffer.alloc(size * size * 3);
	for (let i = 0; i < size * size; i++) {
		colour(i).forEach((v, c) => (data[i * 3 + c] = Math.max(0, Math.min(255, Math.round(v)))));
	}
	const info = await sharp(data, { raw: { width: size, height: size, channels: 3 } })
		.webp({ quality, effort: 6 })
		.toFile(out(name));
	console.log(`${name}: ${(info.size / 1024).toFixed(1)} KB`);
}

{
	const size = 512;
	const age = centre(blend(size, [[noise(size, 3), 0.5], [noise(size, 7), 0.35], [noise(size, 17), 0.25]]));
	// Aged patches lose blue first, so they go tan rather than grey.
	const fall = [0.012, 0.03, 0.062];
	await save('paper-tone.webp', size, 95, (i) => BG.map((v, c) => (v / GRAIN_MEAN) * (1 + age[i] * fall[c])));
}

{
	const size = 640;
	const grain = blend(size, [
		[noise(size, 640), 0.026],
		[noise(size, 320), 0.026],
		[noise(size, 130), 0.011],
		[noise(size, 48), 0.006],
	]);
	fibres(grain, size, 420, 0.05);
	const level = centre(grain);
	await save('paper-grain.webp', size, 88, (i) => [0, 1, 2].map(() => 255 * (GRAIN_MEAN + level[i])));
}
