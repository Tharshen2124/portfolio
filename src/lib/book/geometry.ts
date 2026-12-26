/**
 * The book's shapes. Closed and seen from the front, the spine runs up x = 0,
 * the covers reach out to x = COVER.w, and the front cover faces +z.
 */
import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Shape } from 'three';
import { SPINE_BANDS } from './textures';

export const COVER = { w: 2.1, h: 3, thick: 0.055 };
export const PAGE = { w: 2.02, h: 2.86 };
/** From the inside of one cover to the inside of the other. */
export const DEPTH = 0.5;

const SPINE_BULGE = 0.17;

/** A cover board, its inside at z = 0 and its outside at z = `thick`. */
export function boardGeometry(back = false) {
	const { w, h, thick } = COVER;
	const bevel = 0.014;
	const x0 = bevel;
	const x1 = w - bevel;
	const y1 = h / 2 - bevel;
	const r = 0.05;
	const shape = new Shape();
	shape.moveTo(x0, -y1);
	shape.lineTo(x1 - r, -y1);
	shape.quadraticCurveTo(x1, -y1, x1, -y1 + r);
	shape.lineTo(x1, y1 - r);
	shape.quadraticCurveTo(x1, y1, x1 - r, y1);
	shape.lineTo(x0, y1);
	const geometry = new ExtrudeGeometry(shape, {
		depth: thick - bevel * 2,
		bevelSize: bevel,
		bevelThickness: bevel,
		bevelSegments: 3,
		curveSegments: 6,
	});
	geometry.translate(0, 0, bevel);
	const position = geometry.getAttribute('position');
	const uv = geometry.getAttribute('uv');
	for (let i = 0; i < position.count; i++) {
		const u = position.getX(i) / w;
		uv.setXY(i, back ? 1 - u : u, position.getY(i) / h + 0.5);
	}
	return geometry;
}

/** The rounded spine with its raised bands: a curved strip with a real thickness. */
export function spineGeometry() {
	const across = 28;
	const up = 220;
	const outer = DEPTH / 2 + COVER.thick - 0.004;
	const positions: number[] = [];
	const uvs: number[] = [];
	const index: number[] = [];

	for (const inside of [false, true]) {
		for (let j = 0; j <= up; j++) {
			const v = j / up;
			let raised = 0;
			for (const band of SPINE_BANDS) raised += Math.exp(-(((1 - v - band) / 0.0095) ** 4));
			const grow = inside ? -COVER.thick : 0.032 * raised;
			for (let i = 0; i <= across; i++) {
				const a = (i / across) * Math.PI;
				// Bands fade out before the hinge, so they never cut into a cover.
				const g = inside ? grow : grow * Math.min(1, Math.sin(a) * 1.6);
				positions.push(-(SPINE_BULGE + g) * Math.sin(a), (v - 0.5) * COVER.h, -(outer + (inside ? g : 0)) * Math.cos(a));
				uvs.push(i / across, v);
			}
		}
	}
	const row = across + 1;
	const layer = row * (up + 1);
	const quad = (a: number, b: number, c: number, d: number) => index.push(a, b, c, a, c, d);
	for (let j = 0; j < up; j++) {
		for (let i = 0; i < across; i++) {
			const a = j * row + i;
			quad(a, a + 1, a + row + 1, a + row);
			quad(layer + a, layer + a + row, layer + a + row + 1, layer + a + 1);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
	geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
	geometry.setIndex(index);
	geometry.computeVertexNormals();
	return geometry;
}

/** The top and bottom ends of the spine's leather. */
export function spineCapGeometry() {
	// A hair inside the spine's own surface, so only its ends show.
	const outer = DEPTH / 2 + COVER.thick - 0.012;
	const inner = outer - COVER.thick + 0.016;
	const shape = new Shape();
	shape.absellipse(0, 0, SPINE_BULGE - 0.008, outer, Math.PI / 2, -Math.PI / 2, false, 0);
	shape.absellipse(0, 0, SPINE_BULGE - COVER.thick + 0.008, inner, -Math.PI / 2, Math.PI / 2, true, 0);
	return new ExtrudeGeometry(shape, { depth: COVER.h - 0.002, bevelEnabled: false, curveSegments: 28 })
		.rotateX(-Math.PI / 2)
		.translate(0, -COVER.h / 2 + 0.001, 0);
}

/** The block of pages: rounded at the spine, hollowed at the fore-edge. */
export function blockGeometry(depth: number) {
	const half = depth / 2;
	const shape = new Shape();
	shape.moveTo(0, -half);
	shape.lineTo(PAGE.w, -half);
	shape.quadraticCurveTo(PAGE.w - 0.14, 0, PAGE.w, half);
	shape.lineTo(0, half);
	shape.quadraticCurveTo(-0.2, 0, 0, -half);
	const geometry = new ExtrudeGeometry(shape, { depth: PAGE.h, bevelEnabled: false, curveSegments: 14 })
		.rotateX(-Math.PI / 2)
		.translate(0, -PAGE.h / 2, 0);
	// Sheets lie flat in z, so the edge texture's lines stack in z on every side.
	const position = geometry.getAttribute('position');
	const uv = geometry.getAttribute('uv');
	for (let i = 0; i < position.count; i++) {
		uv.setXY(i, (position.getX(i) + position.getY(i)) * 0.3, position.getZ(i) / depth + 0.5);
	}
	return geometry;
}

const LEAF_STEPS = 28;

/** One loose page, hinged at x = 0. `bendLeaf` shapes it. */
export function leafGeometry() {
	const row = LEAF_STEPS + 1;
	const geometry = new BufferGeometry();
	const uv = new Float32Array(row * 4);
	const index: number[] = [];
	for (let i = 0; i < row; i++) {
		uv.set([i / LEAF_STEPS, 0, i / LEAF_STEPS, 1], i * 4);
		const a = i * 2;
		if (i < LEAF_STEPS) index.push(a, a + 2, a + 3, a, a + 3, a + 1);
	}
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(row * 6), 3));
	geometry.setAttribute('normal', new BufferAttribute(new Float32Array(row * 6), 3));
	geometry.setAttribute('uv', new BufferAttribute(uv, 2));
	geometry.setIndex(index);
	return geometry;
}

/** Turns a leaf `turn` of the way (0 to 1) over to `angle`, its free edge trailing behind. */
export function bendLeaf(geometry: BufferGeometry, turn: number, angle: number) {
	const position = geometry.getAttribute('position');
	const normal = geometry.getAttribute('normal');
	const drag = Math.sin(turn * Math.PI) * 1.25;
	const step = PAGE.w / LEAF_STEPS;
	let x = 0;
	let z = 0;
	for (let i = 0; i <= LEAF_STEPS; i++) {
		const s = i / LEAF_STEPS;
		// Lying open, a page arches up out of the gutter before it settles.
		const arch = turn * 0.6 * Math.exp(-s * 9);
		const a = Math.max(0, turn * angle - drag * s - arch);
		if (i > 0) {
			x += Math.cos(a) * step;
			z += Math.sin(a) * step;
		}
		for (const side of [0, 1]) {
			position.setXYZ(i * 2 + side, x, (side - 0.5) * PAGE.h, z);
			normal.setXYZ(i * 2 + side, -Math.sin(a), 0, Math.cos(a));
		}
	}
	position.needsUpdate = true;
	normal.needsUpdate = true;
}

/** A ribbon marker hanging out of the bottom of the pages, cut to a swallowtail. */
export function ribbonGeometry() {
	const steps = 24;
	const width = 0.12;
	const length = 0.44;
	const positions: number[] = [];
	const index: number[] = [];
	for (let i = 0; i <= steps; i++) {
		const s = i / steps;
		const y = -s * length;
		const z = 0.07 * Math.sin(s * 3.6) * s;
		const x = 0.05 * Math.sin(s * 2.6);
		const notch = i === steps ? 0.075 : 0;
		positions.push(x - width / 2, y, z, x, y + notch, z, x + width / 2, y, z);
		const a = i * 3;
		if (i < steps) index.push(a, a + 3, a + 4, a, a + 4, a + 1, a + 1, a + 4, a + 5, a + 1, a + 5, a + 2);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
	geometry.setIndex(index);
	geometry.computeVertexNormals();
	return geometry;
}
