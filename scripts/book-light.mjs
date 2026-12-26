/**
 * Bakes the light the hero's book reflects: `npm run book-light`.
 *
 * Three.js can make this map in the visitor's browser, but doing so compiles six
 * shaders the book never uses again, and holds the page up while it does. So it's
 * made here, once, and saved to src/assets/room-light.bin. src/lib/book/light.ts
 * reads it back.
 *
 * The file is 16-bit floats, one a texel, as the room's light is a neutral white:
 * for each mip level from 32 pixels down to 8, the six faces of a cube, each more
 * blurred than the last. Rerun this after upgrading Three.js, in case its
 * filtering has changed. It needs Chrome, for WebGL.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../node_modules/three/', import.meta.url));
const out = fileURLToPath(new URL('../src/assets/room-light.bin', import.meta.url));

const chrome = [
	process.env.CHROME_PATH,
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium',
].find((path) => path && existsSync(path));
if (!chrome) throw new Error('No Chrome found: set CHROME_PATH.');

const page = `<!doctype html>
<script type="importmap">{ "imports": { "three": "/build/three.module.js", "three/addons/": "/examples/jsm/" } }</script>
<script type="module">
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

async function bake() {
	const renderer = new THREE.WebGLRenderer();
	const map = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
	const maxLod = map.mipmaps.length - 1;

	// Looks up the map in the direction of each texel of one face. Three.js mirrors
	// a cube map that comes from a file, so x is flipped to match.
	const material = new THREE.ShaderMaterial({
		uniforms: { map: { value: map }, face: { value: 0 }, lod: { value: 0 }, size: { value: 1 } },
		vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
		fragmentShader: \`
			uniform samplerCube map;
			uniform int face;
			uniform float lod, size;
			void main() {
				vec2 p = gl_FragCoord.xy / size * 2.0 - 1.0;
				vec3 d = face == 0 ? vec3(1.0, -p.y, -p.x)
					: face == 1 ? vec3(-1.0, -p.y, p.x)
					: face == 2 ? vec3(p.x, 1.0, p.y)
					: face == 3 ? vec3(p.x, -1.0, -p.y)
					: face == 4 ? vec3(p.x, -p.y, 1.0)
					: vec3(-p.x, -p.y, -1.0);
				gl_FragColor = vec4(textureLod(map, d * vec3(-1.0, 1.0, 1.0), lod).rgb, 1.0);
			}\`,
	});
	const scene = new THREE.Scene();
	const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
	quad.frustumCulled = false;
	scene.add(quad);

	const values = [];
	let tint = 0;
	// Levels 1 to 3 of a map that starts at 64 pixels; light.ts explains the missing 0.
	for (const level of [1, 2, 3]) {
		const size = 64 >> level;
		const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType, depthBuffer: false });
		material.uniforms.size.value = size;
		// Roughness follows level / maxLod, however many levels there are.
		material.uniforms.lod.value = (level / 3) * maxLod;
		for (let face = 0; face < 6; face++) {
			material.uniforms.face.value = face;
			renderer.setRenderTarget(target);
			renderer.render(scene, new THREE.Camera());
			const pixels = new Float32Array(size * size * 4);
			await renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size, pixels);
			for (let i = 0; i < pixels.length; i += 4) {
				const [r, g, b] = pixels.subarray(i, i + 3);
				tint = Math.max(tint, Math.abs(r - g), Math.abs(b - g));
				values.push(THREE.DataUtils.toHalfFloat(g));
			}
		}
	}
	return { values, tint };
}
await fetch('/done', { method: 'POST', body: JSON.stringify(await bake().catch((e) => ({ error: String(e) }))) });
</script>`;

let finish;
const baked = new Promise((resolve) => (finish = resolve));
const server = createServer((request, response) => {
	if (request.method === 'POST') {
		let body = '';
		request.on('data', (chunk) => (body += chunk));
		request.on('end', () => {
			response.end();
			finish(JSON.parse(body));
		});
	} else if (request.url === '/') {
		response.setHeader('content-type', 'text/html').end(page);
	} else {
		const path = join(root, normalize(request.url));
		if (!existsSync(path)) return response.writeHead(404).end();
		response.setHeader('content-type', 'text/javascript').end(readFileSync(path));
	}
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

const profile = mkdtempSync(join(tmpdir(), 'book-light-'));
const browser = spawn(
	chrome,
	['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', `http://127.0.0.1:${server.address().port}/`],
	{ stdio: 'ignore' },
);

try {
	const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Chrome took too long.')), 30_000).unref());
	const { values, tint, error } = await Promise.race([baked, timeout]);
	if (error) throw new Error(error);
	if (tint > 0.01) throw new Error(`The light isn't neutral any more (off by ${tint}): save all three channels.`);
	writeFileSync(out, Uint16Array.from(values));
	console.log(`Wrote ${out}: ${values.length} texels`);
} finally {
	browser.kill();
	server.close();
	server.closeAllConnections();
	await new Promise((resolve) => setTimeout(resolve, 300));
	rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
