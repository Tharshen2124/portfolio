/**
 * Everything printed, tooled or marbled on the book, drawn to canvases at
 * start-up: no image files. The leather's colour, shine and relief come from one
 * piece of artwork, so the gilt is a real metal that catches the light as the book turns.
 */
import { CanvasTexture, DataTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

type Ctx = CanvasRenderingContext2D;

const LEATHER = '#4c1d15';
const GOLD = '#f3c25c';
const PAPER = '#fbf3e1';
const INK = '#2a1a14';
const RUBRIC = '#8f3a22';

function canvas(w: number, h: number): Ctx {
	const el = document.createElement('canvas');
	el.width = w;
	el.height = h;
	return el.getContext('2d')!;
}

function texture(ctx: Ctx, colour = true): Texture {
	const map = new CanvasTexture(ctx.canvas);
	map.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
	map.anisotropy = 8;
	// Once it's on the GPU the canvas has done its job. They're several MB each, and
	// phones only allow a page so much canvas.
	map.onUpdate = () => {
		ctx.canvas.width = ctx.canvas.height = 0;
		map.onUpdate = null;
	};
	return map;
}

/** Lets the browser handle input and paint before the next piece of drawing. */
export type Breathe = () => Promise<void>;

/** One white pixel: stands in for a map that's yet to be drawn, or lets a plain colour share a mapped material's shader. */
export function whiteTexture(): Texture {
	const map = new DataTexture(new Uint8Array(4).fill(255));
	map.colorSpace = SRGBColorSpace;
	map.needsUpdate = true;
	return map;
}

/** The same numbers on every visit, so the book always looks the same. */
function random(seed: number) {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return s / 2147483647;
	};
}

/** The page's own book face, as a canvas `font` value. */
export type Font = (size: number, weight?: number, style?: 'normal' | 'italic') => string;

export async function loadFont(): Promise<Font> {
	const family = getComputedStyle(document.documentElement).getPropertyValue('--font-book').trim() || 'Georgia';
	const font: Font = (size, weight = 500, style = 'normal') => `${style} ${weight} ${size}px ${family}, serif`;
	// Canvas text doesn't wait for a web font, so fetch it first. Without it, Georgia will do.
	await document.fonts.load(font(40)).catch(() => {});
	return font;
}

// --- Leather -----------------------------------------------------------------

/** A tile of leather grain: the creases between cells, as grey levels. */
function grainTile() {
	const size = 256;
	const cells = 26;
	const rand = random(7);
	const points = Array.from({ length: cells * cells }, () => [rand(), rand()]);
	const ctx = canvas(size, size);
	const image = ctx.createImageData(size, size);
	const { data } = image;
	data.fill(255);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const u = (x / size) * cells;
			const v = (y / size) * cells;
			let near = 9;
			let next = 9;
			for (let j = -1; j <= 1; j++) {
				for (let i = -1; i <= 1; i++) {
					const cx = Math.floor(u) + i;
					const cy = Math.floor(v) + j;
					const p = points[((cy + cells) % cells) * cells + ((cx + cells) % cells)];
					const dx = cx + p[0] - u;
					const dy = cy + p[1] - v;
					const d = Math.sqrt(dx * dx + dy * dy);
					if (d < near) {
						next = near;
						near = d;
					} else if (d < next) next = d;
				}
			}
			const level = 95 + 150 * Math.min(1, (next - near) * 2.4);
			const at = (y * size + x) * 4;
			data[at] = data[at + 1] = data[at + 2] = level;
		}
	}
	ctx.putImageData(image, 0, 0);
	return ctx.canvas;
}

export interface LeatherMaps {
	map: Texture;
	/** Relief in red, roughness in green and metalness in blue, as Three.js reads them. */
	surface: Texture;
}

/** Turns gilt artwork, drawn in any opaque colour, into the maps for a piece of leather. */
function leather(w: number, h: number, grain: HTMLCanvasElement, art: (ctx: Ctx) => void, shade?: (ctx: Ctx) => void): LeatherMaps {
	const gilt = canvas(w, h);
	art(gilt);
	// Specks where the leaf has rubbed off.
	const rand = random(w + h);
	gilt.globalCompositeOperation = 'destination-out';
	for (let i = 0; i < 2600; i++) {
		gilt.globalAlpha = rand() * 0.7;
		gilt.beginPath();
		gilt.arc(rand() * w, rand() * h, 0.4 + rand() * 1.3, 0, Math.PI * 2);
		gilt.fill();
	}
	const tinted = (colour: string) => {
		const ctx = canvas(w, h);
		ctx.drawImage(gilt.canvas, 0, 0);
		ctx.globalCompositeOperation = 'source-in';
		ctx.fillStyle = colour;
		ctx.fillRect(0, 0, w, h);
		return ctx.canvas;
	};

	const map = canvas(w, h);
	map.fillStyle = LEATHER;
	map.fillRect(0, 0, w, h);
	map.globalCompositeOperation = 'soft-light';
	map.globalAlpha = 0.5;
	map.fillStyle = map.createPattern(grain, 'repeat')!;
	map.fillRect(0, 0, w, h);
	map.globalCompositeOperation = 'source-over';
	map.globalAlpha = 1;
	// Handled for years: darker at the edges, a little lighter in the middle.
	const worn = map.createRadialGradient(w / 2, h / 2, w * 0.15, w / 2, h / 2, h * 0.62);
	worn.addColorStop(0, 'rgb(170 80 45 / 0.22)');
	worn.addColorStop(0.6, 'rgb(60 15 8 / 0)');
	worn.addColorStop(1, 'rgb(20 4 2 / 0.5)');
	map.fillStyle = worn;
	map.fillRect(0, 0, w, h);
	shade?.(map);
	map.drawImage(tinted(GOLD), 0, 0);

	// One texture for all three: the grain, kept to the red channel, over an even green.
	const surface = canvas(w, h);
	surface.fillStyle = surface.createPattern(grain, 'repeat')!;
	surface.fillRect(0, 0, w, h);
	surface.globalCompositeOperation = 'multiply';
	surface.fillStyle = 'rgb(255 0 0)';
	surface.fillRect(0, 0, w, h);
	surface.globalCompositeOperation = 'lighter';
	surface.fillStyle = 'rgb(0 150 0)';
	surface.fillRect(0, 0, w, h);
	surface.globalCompositeOperation = 'source-over';
	// The tooling is pressed in, and smooth.
	surface.drawImage(tinted('rgb(150 92 140)'), 0, 0);

	return { map: texture(map), surface: texture(surface, false) };
}

// --- Ornament ----------------------------------------------------------------

/** A twelve-pointed rosette, drawn in the current stroke and fill colours. */
function rosette(ctx: Ctx, x: number, y: number, r: number) {
	ctx.save();
	ctx.translate(x, y);
	ctx.lineWidth = Math.max(1.5, r * 0.018);
	const ring = (radius: number) => {
		ctx.beginPath();
		ctx.arc(0, 0, radius, 0, Math.PI * 2);
		ctx.stroke();
	};
	const points = 12;
	for (let i = 0; i < points; i++) {
		ctx.save();
		ctx.rotate((i / points) * Math.PI * 2);
		// Long rays, alternately solid and open.
		const long = i % 2 === 0;
		const tip = long ? r : r * 0.8;
		ctx.beginPath();
		ctx.moveTo(0, -tip);
		ctx.quadraticCurveTo(r * 0.05, -r * 0.55, r * 0.11, -r * 0.42);
		ctx.lineTo(0, -r * 0.3);
		ctx.lineTo(-r * 0.11, -r * 0.42);
		ctx.quadraticCurveTo(-r * 0.05, -r * 0.55, 0, -tip);
		if (long) ctx.fill();
		else ctx.stroke();
		// Petals inside the ring.
		ctx.beginPath();
		ctx.moveTo(0, -r * 0.07);
		ctx.quadraticCurveTo(r * 0.07, -r * 0.17, 0, -r * 0.27);
		ctx.quadraticCurveTo(-r * 0.07, -r * 0.17, 0, -r * 0.07);
		ctx.fill();
		// Dots between the rays.
		ctx.rotate(Math.PI / points);
		ctx.beginPath();
		ctx.arc(0, -r * 0.66, r * 0.022, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
	}
	ring(r * 0.3);
	ring(r * 0.045);
	ctx.restore();
}

/** One corner's scrollwork, growing right and down from the origin. */
function flourish(ctx: Ctx, size: number) {
	ctx.lineWidth = size * 0.03;
	ctx.lineCap = 'round';
	for (const mirror of [false, true]) {
		ctx.save();
		if (mirror) ctx.transform(0, 1, 1, 0, 0, 0);
		ctx.beginPath();
		ctx.moveTo(size * 0.06, size * 0.06);
		ctx.bezierCurveTo(size * 0.4, size * 0.02, size * 0.62, size * 0.36, size * 0.4, size * 0.38);
		ctx.bezierCurveTo(size * 0.26, size * 0.38, size * 0.3, size * 0.2, size * 0.42, size * 0.25);
		ctx.moveTo(size * 0.42, size * 0.09);
		ctx.bezierCurveTo(size * 0.65, size * 0.02, size * 0.78, size * 0.22, size * 0.98, size * 0.05);
		ctx.stroke();
		// A leaf off the stem.
		ctx.beginPath();
		ctx.moveTo(size * 0.55, size * 0.1);
		ctx.quadraticCurveTo(size * 0.66, size * 0.14, size * 0.7, size * 0.3);
		ctx.quadraticCurveTo(size * 0.55, size * 0.26, size * 0.55, size * 0.1);
		ctx.fill();
		ctx.beginPath();
		ctx.arc(size * 1.04, size * 0.05, size * 0.025, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
	}
}

/** The gilt border both covers share. */
function coverFrame(ctx: Ctx, w: number, h: number) {
	ctx.fillStyle = ctx.strokeStyle = '#fff';
	const box = (inset: number, line: number) => {
		ctx.lineWidth = line;
		ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
	};
	box(66, 9);
	box(84, 3);
	box(118, 3);
	// A run of beads between the lines.
	const inset = 101;
	const beads = (x0: number, y0: number, x1: number, y1: number) => {
		const count = Math.round(Math.hypot(x1 - x0, y1 - y0) / 21);
		for (let i = 0; i < count; i++) {
			ctx.beginPath();
			ctx.arc(x0 + ((x1 - x0) * i) / count, y0 + ((y1 - y0) * i) / count, 4, 0, Math.PI * 2);
			ctx.fill();
		}
	};
	beads(inset, inset, w - inset, inset);
	beads(w - inset, inset, w - inset, h - inset);
	beads(w - inset, h - inset, inset, h - inset);
	beads(inset, h - inset, inset, inset);

	for (const [x, y] of [
		[0, 0],
		[1, 0],
		[1, 1],
		[0, 1],
	]) {
		ctx.save();
		ctx.translate(x ? w - 128 : 128, y ? h - 128 : 128);
		ctx.scale(x ? -1 : 1, y ? -1 : 1);
		flourish(ctx, 190);
		ctx.restore();
	}
}

/** A short rule with a lozenge in the middle. */
function divider(ctx: Ctx, x: number, y: number, half: number) {
	ctx.beginPath();
	ctx.moveTo(x - half, y);
	ctx.lineTo(x - 20, y);
	ctx.moveTo(x + 20, y);
	ctx.lineTo(x + half, y);
	ctx.lineWidth = 3;
	ctx.stroke();
	ctx.beginPath();
	ctx.moveTo(x, y - 9);
	ctx.lineTo(x + 11, y);
	ctx.lineTo(x, y + 9);
	ctx.lineTo(x - 11, y);
	ctx.fill();
}

function centred(ctx: Ctx, text: string, x: number, y: number, font: string, spacing = 0) {
	ctx.font = font;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'alphabetic';
	ctx.letterSpacing = `${spacing}px`;
	// Letter-spacing also follows the last letter; nudge the line back to centre.
	ctx.fillText(text, x + spacing / 2, y);
	ctx.letterSpacing = '0px';
}

// --- The pieces ----------------------------------------------------------------

export interface BookText {
	title: string;
	author: string;
	/** One short word for the narrow spine. */
	spineAuthor: string;
	imprint: string;
	quote: string;
}

const COVER_W = 1024;
const COVER_H = 1463;

export async function coverMaps(font: Font, text: BookText, breathe: Breathe) {
	const grain = grainTile();
	await breathe();
	/** The crease the board folds along, beside the spine. */
	const hinge = (x: number) => (ctx: Ctx) => {
		const crease = ctx.createLinearGradient(x - 20, 0, x + 20, 0);
		crease.addColorStop(0, 'rgb(15 3 1 / 0)');
		crease.addColorStop(0.5, 'rgb(15 3 1 / 0.6)');
		crease.addColorStop(1, 'rgb(15 3 1 / 0)');
		ctx.fillStyle = crease;
		ctx.fillRect(x - 20, 0, 40, COVER_H);
	};
	const mid = COVER_W / 2;

	const front = leather(
		COVER_W,
		COVER_H,
		grain,
		(ctx) => {
			coverFrame(ctx, COVER_W, COVER_H);
			centred(ctx, text.title, mid, 448, font(112, 600));
			divider(ctx, mid, 510, 190);
			rosette(ctx, mid, 800, 215);
			divider(ctx, mid, 1090, 190);
			centred(ctx, text.author, mid, 1166, font(54, 500), 1);
		},
		hinge(28),
	);
	await breathe();

	const back = leather(
		COVER_W,
		COVER_H,
		grain,
		(ctx) => {
			coverFrame(ctx, COVER_W, COVER_H);
			rosette(ctx, mid, 690, 270);
			centred(ctx, text.imprint, mid, 1166, font(54, 500), 1);
		},
		hinge(COVER_W - 28),
	);
	await breathe();

	const w = 440;
	const spine = leather(w, COVER_H, grain, (ctx) => {
		ctx.fillStyle = ctx.strokeStyle = '#fff';
		// A line either side of each raised band; the art sits in the panels between.
		for (const v of [0.035, ...SPINE_BANDS, 0.965]) {
			for (const offset of [-32, 32]) ctx.fillRect(0, v * COVER_H + offset - 2, w, 4);
		}
		const panel = (i: number) => ((SPINE_BANDS[i - 1] ?? 0.035) + (SPINE_BANDS[i] ?? 0.965)) / 2;
		const words = text.title.split(' ');
		words.forEach((word, i) => {
			centred(ctx, word, w / 2, panel(1) * COVER_H + 17 + (i - (words.length - 1) / 2) * 56, font(56, 600));
		});
		for (const i of [0, 2, 3]) rosette(ctx, w / 2, panel(i) * COVER_H, 72);
		centred(ctx, text.spineAuthor, w / 2, panel(4) * COVER_H + 12, font(44, 500));
	});

	return { front, back, spine };
}

/** Where the raised bands cross the spine, as fractions of its height from the top. */
export const SPINE_BANDS = [0.2, 0.41, 0.6, 0.79];

/** Marbled endpaper: bands of colour combed through each other. */
export async function marbledTexture(breathe: Breathe): Promise<Texture> {
	const w = 480;
	const h = 685;
	const ctx = canvas(w, h);
	const image = ctx.createImageData(w, h);
	const { data } = image;
	data.fill(255);
	const inks = [
		[108, 38, 26],
		[186, 112, 56],
		[238, 214, 170],
		[52, 62, 62],
		[142, 58, 36],
		[222, 178, 104],
	];
	for (let y = 0; y < h; y++) {
		if (y % 60 === 59) await breathe();
		for (let x = 0; x < w; x++) {
			const u = x / 36;
			const v = y / 36;
			const a = u + 0.9 * Math.sin(v * 1.7 + 1.3 * Math.sin(u * 0.9)) + 0.35 * Math.sin(v * 4.1 + u);
			const b = v + 0.8 * Math.sin(u * 2.1 + Math.sin(v * 1.2)) + 0.3 * Math.sin(u * 5.3 + v * 2);
			const t = (a * 0.55 + b * 0.8 + 0.7 * Math.sin(a * 1.9 + b) + 40) * 2.2;
			const ink = inks[Math.floor(t) % inks.length];
			// A dark vein where two inks meet.
			const edge = 0.72 + 0.28 * Math.min(1, Math.min(t % 1, 1 - (t % 1)) * 7);
			const at = (y * w + x) * 4;
			for (let i = 0; i < 3; i++) data[at + i] = ink[i] * edge;
		}
	}
	ctx.putImageData(image, 0, 0);
	return texture(ctx);
}

/** A sheet of paper, shaded where it dips into the gutter. */
function paper(gutter: 'left' | 'right') {
	const ctx = canvas(COVER_W, COVER_H);
	ctx.fillStyle = PAPER;
	ctx.fillRect(0, 0, COVER_W, COVER_H);
	const rand = random(gutter === 'left' ? 11 : 23);
	for (let i = 0; i < 5000; i++) {
		ctx.fillStyle = `rgb(120 80 30 / ${rand() * 0.07})`;
		ctx.fillRect(rand() * COVER_W, rand() * COVER_H, 1 + rand() * 5, 1 + rand() * 2);
	}
	const [from, to] = gutter === 'left' ? [0, 230] : [COVER_W, COVER_W - 230];
	const dip = ctx.createLinearGradient(from, 0, to, 0);
	dip.addColorStop(0, 'rgb(80 45 15 / 0.55)');
	dip.addColorStop(0.25, 'rgb(100 60 25 / 0.2)');
	dip.addColorStop(1, 'rgb(120 75 30 / 0)');
	ctx.fillStyle = dip;
	ctx.fillRect(0, 0, COVER_W, COVER_H);
	return ctx;
}

/** Breaks text into lines, starting further in on the first `inset.lines`. */
function wrap(ctx: Ctx, text: string, width: number, inset: { lines: number; by: number }) {
	const lines: string[] = [];
	let line = '';
	for (const word of text.split(' ')) {
		const longer = line ? `${line} ${word}` : word;
		const room = width - (lines.length < inset.lines ? inset.by : 0);
		if (line && ctx.measureText(longer).width > room) {
			lines.push(line);
			line = word;
		} else line = longer;
	}
	return [...lines, line];
}

/** The page the book opens at: the quote, with a red initial two lines deep. */
export function quoteTexture(font: Font, quote: string): Texture {
	const ctx = paper('left');
	const left = 158;
	const size = 94;
	const leading = 116;
	const capSize = 258;

	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	ctx.font = font(capSize, 500);
	const by = ctx.measureText(quote[0]).width + 26;
	ctx.font = font(size, 500);
	const lines = wrap(ctx, quote.slice(1).trim(), COVER_W - left - 110, { lines: 2, by });
	const top = (COVER_H - lines.length * leading) / 2 + size * 0.7;

	ctx.fillStyle = INK;
	lines.forEach((line, i) => ctx.fillText(line, left + (i < 2 ? by : 0), top + i * leading));
	ctx.fillStyle = RUBRIC;
	ctx.font = font(capSize, 500);
	ctx.fillText(quote[0], left, top + leading);

	ctx.fillStyle = ctx.strokeStyle = RUBRIC;
	const mid = (left + COVER_W - 110) / 2;
	divider(ctx, mid, top - 190, 150);
	divider(ctx, mid, top + lines.length * leading + 10, 150);
	return texture(ctx);
}

/** The left-hand page: an ornament in brown ink. */
export function frontispieceTexture(): Texture {
	const ctx = paper('right');
	ctx.fillStyle = ctx.strokeStyle = 'rgb(110 58 32 / 0.8)';
	rosette(ctx, COVER_W / 2 - 24, COVER_H / 2, 230);
	return mirrored(texture(ctx));
}

export const blankTexture = () => texture(paper('left'));

/** For the back of a leaf, which sees the front's coordinates from behind. */
function mirrored(map: Texture) {
	map.wrapS = RepeatWrapping;
	map.repeat.x = -1;
	map.offset.x = 1;
	return map;
}

/** The edges of the pages: one thin line a sheet. */
export function pageEdgeTexture(): Texture {
	const ctx = canvas(256, 256);
	ctx.fillStyle = '#ead9b6';
	ctx.fillRect(0, 0, 256, 256);
	const rand = random(3);
	for (let y = 0; y < 256; y += 2) {
		ctx.fillStyle = `rgb(${95 + rand() * 40} 62 26 / ${0.08 + rand() * 0.34})`;
		ctx.fillRect(0, y, 256, 1);
	}
	const map = texture(ctx);
	map.wrapS = RepeatWrapping;
	return map;
}

/** The soft shadow on the paper under the floating book. */
export function shadowTexture(): Texture {
	const ctx = canvas(128, 128);
	const spot = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
	spot.addColorStop(0, 'rgb(74 40 16 / 0.5)');
	spot.addColorStop(0.45, 'rgb(74 40 16 / 0.2)');
	spot.addColorStop(1, 'rgb(74 40 16 / 0)');
	ctx.fillStyle = spot;
	ctx.fillRect(0, 0, 128, 128);
	return texture(ctx);
}
