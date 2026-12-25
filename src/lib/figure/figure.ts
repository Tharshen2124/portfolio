/**
 * The glowing figure: a soft gradient bust that rises from the bottom of the
 * hero and turns its head to follow the cursor. Head, neck and shoulders are
 * built here (no model file); the colour, glow and eyes are all in the shader.
 *
 * World units: the head is 2 wide and 2.84 tall, its centre at the origin.
 */
import {
	Group,
	LatheGeometry,
	Mesh,
	PerspectiveCamera,
	Scene,
	ShaderMaterial,
	SphereGeometry,
	SplineCurve,
	Vector2,
	Vector3,
	WebGLRenderer,
	type BufferGeometry,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fragmentShader, vertexShader } from './shaders';

const HEAD_HALF_HEIGHT = 1.42;
/** Top of the neck: the head turns about this point. */
const PIVOT = new Vector3(0, -0.9, -0.25);
/** The frame runs from the crown down to here, across the upper chest. */
const FIGURE_TOP = HEAD_HALF_HEIGHT;
const FIGURE_BOTTOM = -5;
/** On a narrow screen, keep at least this much width in view (the shoulders are 5.3). */
const MIN_VIEW_WIDTH = 5.7;
const FOV = 28;

const MAX_YAW = 0.55;
const MAX_LOOK_UP = 0.38;
const MAX_LOOK_DOWN = 0.3;
/** How far below its resting place the figure starts its rise. */
const RISE = 3.6;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smoothstep = (a: number, b: number, x: number) => {
	const t = clamp01((x - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

// --- Geometry ----------------------------------------------------------------

/** How much narrower the head is at a height on the unit sphere: a tapering chin. */
const headWidthAt = (y: number) => 1 - 0.18 * smoothstep(0.3, -1, y);

/** Shapes a point on the unit sphere into the egg-shaped head. */
function shapeHead(s: Vector3, out = new Vector3()) {
	const chin = smoothstep(0.2, -1, s.y);
	let z = s.z * (1 - 0.15 * chin) * 1.08;
	z *= 1 - 0.07 * smoothstep(-0.2, 0.7, s.z); // a flatter face
	z += 0.06 * chin - 0.08 * smoothstep(0, 1, s.y); // chin forward, crown back
	return out.set(s.x * headWidthAt(s.y), s.y * HEAD_HALF_HEIGHT, z);
}

/** Drops the seams a sphere or lathe repeats, so normals run smooth across them. */
function welded(geometry: BufferGeometry) {
	geometry.deleteAttribute('uv');
	geometry.deleteAttribute('normal');
	return mergeVertices(geometry, 1e-5);
}

function headGeometry() {
	const geometry = welded(new SphereGeometry(1, 96, 72));
	const position = geometry.getAttribute('position');
	const s = new Vector3();
	const p = new Vector3();
	for (let i = 0; i < position.count; i++) {
		shapeHead(s.fromBufferAttribute(position, i), p);
		position.setXYZ(i, p.x, p.y, p.z);
	}
	geometry.computeVertexNormals();
	return geometry;
}

/** Radius against height for the neck and shoulders, bottom up. */
const PROFILE: [number, number][] = [
	[2.62, -6.2],
	[2.65, -3.8],
	[2.62, -3.25],
	[2.5, -2.88],
	[2.22, -2.58],
	[1.75, -2.36],
	[1.15, -2.16],
	[0.68, -1.94],
	[0.54, -1.7],
	[0.52, -1.4],
	[0.52, -0.55],
];

function torsoGeometry() {
	const curve = new SplineCurve(PROFILE.map(([r, y]) => new Vector2(r, y)));
	// phiStart = PI puts the lathe's seam at the back.
	const geometry = welded(new LatheGeometry(curve.getSpacedPoints(100), 96, Math.PI, Math.PI * 2));
	const position = geometry.getAttribute('position');
	for (let i = 0; i < position.count; i++) {
		// A round neck flattening into a chest that is wider than it is deep.
		const chest = smoothstep(-1.75, -2.75, position.getY(i));
		position.setZ(i, position.getZ(i) * (1 - 0.56 * chest) + 0.22 * chest);
	}
	geometry.computeVertexNormals();
	facingOut(geometry);
	return geometry;
}

/** Flips the winding if the normals came out pointing into the body. */
function facingOut(geometry: BufferGeometry) {
	const position = geometry.getAttribute('position');
	const normal = geometry.getAttribute('normal');
	let outward = 0;
	for (let i = 0; i < position.count; i += 97) {
		outward += position.getX(i) * normal.getX(i) + position.getZ(i) * normal.getZ(i);
	}
	if (outward >= 0) return;
	const index = geometry.getIndex()!;
	for (let i = 0; i < index.count; i += 3) {
		const b = index.getX(i + 1);
		index.setX(i + 1, index.getX(i + 2));
		index.setX(i + 2, b);
	}
	geometry.computeVertexNormals();
}

/** Where an eye sits on the face, with the frame its shape is drawn in. */
function eyeFrame(x: number, y: number) {
	const sy = y / HEAD_HALF_HEIGHT;
	const sx = x / headWidthAt(sy);
	const s = new Vector3(sx, sy, Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy)));
	const centre = shapeHead(s);

	const up = new Vector3(0, 1, 0);
	const across = up.clone().cross(s).normalize();
	const down = s.clone().cross(across).normalize();
	const step = 1e-3;
	const a = shapeHead(s.clone().addScaledVector(across, step).normalize()).sub(centre);
	const b = shapeHead(s.clone().addScaledVector(down, step).normalize()).sub(centre);
	const normal = a.cross(b).normalize();
	if (normal.dot(centre) < 0) normal.negate();

	const tangent = up.clone().cross(normal).normalize();
	const bitangent = normal.clone().cross(tangent).normalize();
	return { centre, normal, tangent, bitangent };
}

// --- Motion helpers ----------------------------------------------------------

interface Spring {
	x: number;
	v: number;
}

/** A slightly underdamped spring: the head settles with a hint of overshoot. */
function follow(s: Spring, target: number, dt: number, stiffness = 38, damping = 11) {
	s.v += ((target - s.x) * stiffness - s.v * damping) * dt;
	s.x += s.v * dt;
}

function cssColour(name: string, fallback: [number, number, number]) {
	const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	const hex = /^#([0-9a-f]{6})$/i.exec(value)?.[1];
	if (!hex) return new Vector3(...fallback);
	const n = parseInt(hex, 16);
	return new Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Lets the browser handle input and paint before the next piece of set-up. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

// --- Mount -------------------------------------------------------------------

/**
 * Draws the figure into the host's canvas and starts it watching the pointer.
 * Sets `data-state` on the host: `ready` after the first frame, `fallback`
 * when WebGL is unavailable (the host then shows its still picture).
 * Sets up in short steps, so a slow phone still scrolls and taps meanwhile.
 * Resolves to a function that stops and frees everything.
 */
export async function mountFigure(
	host: HTMLElement,
	stage: HTMLElement,
	context: WebGL2RenderingContext,
): Promise<() => void> {
	const canvas = context.canvas as HTMLCanvasElement;
	await breathe();

	let renderer: WebGLRenderer;
	try {
		renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true });
	} catch {
		host.dataset.state = 'fallback';
		return () => {};
	}
	renderer.setClearColor(0x000000, 0);
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

	await breathe();

	const scene = new Scene();
	const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);

	const shared = {
		uTime: { value: 0 },
		uResolution: { value: new Vector2(1, 1) },
		uBg: { value: cssColour('--bg', [1, 1, 1]) },
	};

	const eyes = [eyeFrame(-0.42, -0.11), eyeFrame(0.42, -0.11)];
	const headUniforms = {
		...shared,
		uEyeC: { value: eyes.map((e) => e.centre) },
		uEyeT: { value: eyes.map((e) => e.tangent) },
		uEyeB: { value: eyes.map((e) => e.bitangent) },
		uEyeN: { value: eyes.map((e) => e.normal) },
		uEyeSize: { value: new Vector2(0.14, 0.19) },
		uEyeShift: { value: new Vector2() },
		uBlink: { value: 1 },
		uWink: { value: 0 },
		uHappy: { value: 0 },
	};

	const material = (uniforms: Record<string, { value: unknown }>, defines: Record<string, string> = {}) =>
		new ShaderMaterial({ uniforms, defines, vertexShader, fragmentShader, transparent: true });

	const torso = new Mesh(torsoGeometry(), material(shared));
	torso.position.z = PIVOT.z;
	torso.renderOrder = 0;

	await breathe();
	const head = new Mesh(headGeometry(), material(headUniforms, { HEAD: '' }));
	head.position.copy(PIVOT).negate();
	head.renderOrder = 1;

	const neck = new Group();
	neck.position.copy(PIVOT);
	neck.rotation.order = 'YXZ';
	neck.add(head);

	const figure = new Group();
	figure.add(torso, neck);
	scene.add(figure);

	// --- Framing: the crown sits under the title, the chest runs off the bottom.

	const view = { w: 1, h: 1, headX: 0, headY: 0, headRx: 1, headRy: 1 };

	function frame() {
		const w = Math.max(1, host.clientWidth);
		const h = Math.max(1, host.clientHeight);
		const aspect = w / h;
		const range = FIGURE_TOP - FIGURE_BOTTOM;
		const crown = aspect < 0.85 ? 0.48 : 0.4;
		const visible = Math.max(range / (1 - crown), MIN_VIEW_WIDTH / aspect);
		const top = FIGURE_BOTTOM + visible;

		camera.aspect = aspect;
		camera.position.set(0, top - visible / 2, visible / 2 / Math.tan((FOV * Math.PI) / 360));
		camera.updateProjectionMatrix();
		renderer.setSize(w, h, false);
		renderer.getDrawingBufferSize(shared.uResolution.value);

		const px = h / visible;
		Object.assign(view, { w, h, headX: w / 2, headY: top * px, headRx: px, headRy: HEAD_HALF_HEIGHT * px });
		stage.style.setProperty('--crown', `${((top - FIGURE_TOP) / visible) * 100}%`);
		stage.style.setProperty('--head-y', `${(view.headY / h) * 100}%`);
		stage.style.setProperty('--head-r', `${view.headRy}px`);
	}

	// --- Input

	const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	let reduced = reducedQuery.matches;
	const onReduced = () => (reduced = reducedQuery.matches);

	let time = 0;
	const pointer = { x: 0, y: 0, active: false, mouse: true, at: -Infinity };
	let winkAt = -Infinity;

	const onMove = (e: PointerEvent) => {
		Object.assign(pointer, { x: e.clientX, y: e.clientY, active: true, mouse: e.pointerType === 'mouse', at: time });
	};
	const onDown = (e: PointerEvent) => {
		onMove(e);
		if (e.button === 0) winkAt = time;
	};
	const onTouch = (e: TouchEvent) => {
		const touch = e.touches[0];
		if (touch) Object.assign(pointer, { x: touch.clientX, y: touch.clientY, active: true, mouse: false, at: time });
	};
	const onOut = (e: PointerEvent) => {
		if (!e.relatedTarget && e.pointerType === 'mouse') pointer.active = false;
	};
	const onBlur = () => (pointer.active = false);

	window.addEventListener('pointermove', onMove, { passive: true });
	window.addEventListener('pointerdown', onDown, { passive: true });
	window.addEventListener('touchmove', onTouch, { passive: true });
	window.addEventListener('pointerout', onOut, { passive: true });
	window.addEventListener('blur', onBlur);
	reducedQuery.addEventListener('change', onReduced);

	// --- Animation

	const yaw: Spring = { x: 0, v: 0 };
	const pitch: Spring = { x: -0.15, v: 0 };
	const happy: Spring = { x: 0, v: 0 };
	let nextBlink = 1.6;
	let blinkAt = -1;
	let last = performance.now();
	let firstFrame = true;

	function tick(now: number) {
		const dt = Math.min((now - last) / 1000, 1 / 20);
		last = now;
		time += dt;
		const t = time;

		// Rise out of the floor, once.
		const intro = reduced ? 1 : easeOutCubic(clamp01((t - 0.15) / 1.9));
		const breath = reduced ? 0 : Math.sin(t * 1.7);
		figure.position.y = -RISE * (1 - intro) + breath * 0.012;
		torso.scale.x = 1 + breath * 0.004;
		// Fade the finished picture, not each mesh: a see-through head would show
		// the top of the neck inside it.
		canvas.style.opacity = String(reduced ? 1 : clamp01((t - 0.1) / 0.8));
		shared.uTime.value = reduced ? 0 : t;

		// Where to look: the pointer, or a slow look around when there is none.
		const idle = !pointer.active || (!pointer.mouse && t - pointer.at > 3);
		let lookYaw: number;
		let lookPitch: number;
		let delight = 0;
		if (idle) {
			lookYaw = reduced ? 0 : MAX_YAW * (0.42 * Math.sin(t * 0.33) + 0.12 * Math.sin(t * 0.87 + 1.1));
			lookPitch = reduced ? -0.12 : -0.16 + 0.1 * Math.sin(t * 0.26 + 0.6);
		} else {
			const rect = host.getBoundingClientRect();
			const dx = pointer.x - (rect.left + view.headX);
			const dy = pointer.y - (rect.top + view.headY);
			lookYaw = MAX_YAW * Math.tanh(dx / (view.w * 0.38));
			const up = Math.tanh(dy / (view.h * 0.42));
			lookPitch = up * (up < 0 ? MAX_LOOK_UP : MAX_LOOK_DOWN);
			// A pointer on the face makes it smile with its eyes.
			const ex = dx / view.headRx;
			const ey = dy / view.headRy;
			delight = ex * ex + ey * ey < 1.1 ? 1 : 0;
		}
		follow(yaw, lookYaw, dt);
		follow(pitch, lookPitch, dt);
		follow(happy, delight, dt, 60, 14);
		neck.rotation.set(pitch.x, yaw.x, -yaw.x * 0.12);
		torso.rotation.y = yaw.x * 0.12;

		const u = headUniforms;
		u.uEyeShift.value.set((yaw.x / MAX_YAW) * 0.03, (-pitch.x / MAX_LOOK_UP) * 0.022);
		u.uHappy.value = clamp01(happy.x);

		// Blink now and then; sometimes twice.
		if (!reduced && blinkAt < 0 && t > nextBlink) blinkAt = t;
		if (blinkAt >= 0) {
			const k = (t - blinkAt) / 0.17;
			if (k >= 1) {
				blinkAt = -1;
				nextBlink = t + (Math.random() < 0.18 ? 0.25 : 2.4 + Math.random() * 3.6);
				u.uBlink.value = 1;
			} else {
				u.uBlink.value = 1 - Math.sin(k * Math.PI);
			}
		}

		// A click or tap gets a wink.
		const w = (t - winkAt) / 0.55;
		u.uWink.value = w >= 0 && w <= 1 ? smoothstep(0, 0.25, w) * (1 - smoothstep(0.6, 1, w)) : 0;

		renderer.render(scene, camera);
		if (firstFrame && !failed) {
			firstFrame = false;
			host.dataset.state = 'ready';
		}
	}

	// --- Run only while the hero is on screen and the tab is visible.

	let raf = 0;
	let running = false;
	let onScreen = true;
	let failed = false;
	const loop = (now: number) => {
		raf = requestAnimationFrame(loop);
		tick(now);
	};
	const sync = () => {
		const should = onScreen && !document.hidden;
		if (should && !running) {
			running = true;
			last = performance.now();
			raf = requestAnimationFrame(loop);
		} else if (!should && running) {
			running = false;
			cancelAnimationFrame(raf);
		}
	};

	const onLost = (e: Event) => {
		e.preventDefault();
		failed = true;
		host.dataset.state = 'fallback';
		onScreen = false;
		sync();
	};
	canvas.addEventListener('webglcontextlost', onLost);

	// Three.js reports a shader that fails to compile or link here, during the
	// first render; show the still picture rather than an empty glow.
	renderer.debug.onShaderError = () => {
		failed = true;
		host.dataset.state = 'fallback';
		onScreen = false;
		sync();
	};

	// Compiles the shaders off the main thread where the browser can.
	await breathe();
	frame();
	await renderer.compileAsync(scene, camera);

	const resize = new ResizeObserver(() => {
		frame();
		if (!running && !failed) tick(performance.now());
	});
	resize.observe(host);
	const visibility = new IntersectionObserver(([entry]) => {
		onScreen = entry.isIntersecting && !failed;
		sync();
	});
	visibility.observe(host);
	document.addEventListener('visibilitychange', sync);

	sync();

	return () => {
		onScreen = false;
		sync();
		resize.disconnect();
		visibility.disconnect();
		document.removeEventListener('visibilitychange', sync);
		canvas.removeEventListener('webglcontextlost', onLost);
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerdown', onDown);
		window.removeEventListener('touchmove', onTouch);
		window.removeEventListener('pointerout', onOut);
		window.removeEventListener('blur', onBlur);
		reducedQuery.removeEventListener('change', onReduced);
		for (const mesh of [torso, head]) {
			mesh.geometry.dispose();
			(mesh.material as ShaderMaterial).dispose();
		}
		renderer.dispose();
	};
}
