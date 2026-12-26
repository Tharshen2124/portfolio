/**
 * The lit room the book reflects, so the gilt has something to catch. It's baked
 * by scripts/book-light.mjs, blurred for each roughness, ready for the GPU.
 */
import { CompressedCubeTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, type CompressedTexture } from 'three';
import lightUrl from '../../assets/room-light.bin?url';

const SIZE = 64;
/** Mip levels 1 to 3 are in the file. */
const LEVELS = 4;

export function roomLight() {
	// Level 0 is for mirrors, and stays black: nothing on the book is smoother than
	// its gilt, at 0.36, which reads levels 1 and 2.
	const faces = Array.from({ length: 6 }, () => ({
		width: SIZE,
		height: SIZE,
		mipmaps: Array.from({ length: LEVELS }, (_, level) => {
			const size = SIZE >> level;
			return { width: size, height: size, data: new Uint16Array(size * size * 4) };
		}),
	}));
	// Three.js's one kind of cube map that brings its own mip levels. In RGBA it isn't
	// compressed at all.
	const texture = new CompressedCubeTexture(faces as unknown as CompressedTexture[], RGBAFormat as never, HalfFloatType);
	texture.isPMREMTexture = true;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;

	const loaded = fetch(lightUrl)
		.then((response) => {
			if (!response.ok) throw new Error(`${lightUrl}: ${response.status}`);
			return response.arrayBuffer();
		})
		.then((buffer) => {
			const values = new Uint16Array(buffer);
			let at = 0;
			for (let level = 1; level < LEVELS; level++) {
				for (const { mipmaps } of faces) {
					const { data } = mipmaps[level];
					for (let i = 0; i < data.length; i += 4) {
						data.fill(values[at++], i, i + 3);
						data[i + 3] = 0x3c00; // 1, as a half float.
					}
				}
			}
			texture.needsUpdate = true;
		});

	/** The texture can be compiled against straight away, but only drawn with once it's loaded. */
	return { texture, loaded };
}
