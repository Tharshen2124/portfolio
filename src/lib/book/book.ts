/**
 * The hero's floating book: a leather-bound volume that turns when dragged, and
 * opens at its one written page when clicked. All of it is built here and in
 * the two files beside this one; there are no model or image files.
 */
import {
	AmbientLight,
	BackSide,
	BoxGeometry,
	DirectionalLight,
	DoubleSide,
	FrontSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	NeutralToneMapping,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	Raycaster,
	Scene,
	Vector2,
	WebGLRenderer,
	type BufferGeometry,
	type Material,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
	bendLeaf,
	blockGeometry,
	boardGeometry,
	COVER,
	DEPTH,
	leafGeometry,
	PAGE,
	ribbonGeometry,
	spineCapGeometry,
	spineGeometry,
} from './geometry';
import { bookSounds } from './sounds';
import {
	blankTexture,
	coverMaps,
	frontispieceTexture,
	loadFont,
	marbledTexture,
	pageEdgeTexture,
	quoteTexture,
	shadowTexture,
	type BookText,
	type LeatherMaps,
} from './textures';

const FOV = 26;
const TURN = Math.PI * 2;

/** How the book rests, turned a little so its spine shows from either side. */
const FRONT = 0.42;
const SPINE = Math.PI / 2;
const BACK = Math.PI - 0.42;
const REST_PITCH = 0.13;
const REST_ROLL = -0.045;

/** How far round the cover goes; short of flat, so the spread cups towards the reader. */
const COVER_ANGLE = 3;
const LEAVES = 4;
const OPEN_SECONDS = 2.1;
const CLOSE_SECONDS = 1.3;
/** How open the book is when each leaf starts to turn, and how long its turn takes. */
const leafStart = (i: number) => 0.16 + i * 0.09;
const LEAF_TURN = 0.57;

/** A press that moves less than this many pixels is a click. */
const CLICK_SLOP = 6;

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (x: number) => {
	const t = clamp(x, 0, 1);
	return t * t * t * (t * (t * 6 - 15) + 10);
};
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

interface Spring {
	x: number;
	v: number;
}

function follow(s: Spring, target: number, dt: number, stiffness = 42, damping = 11) {
	s.v += ((target - s.x) * stiffness - s.v * damping) * dt;
	s.x += s.v * dt;
}

/** Lets the browser handle input and paint before the next piece of set-up. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

export interface BookElements {
	/** Holds the canvas, and gets `data-state`: `ready` once drawn, `fallback` if it can't be. */
	host: HTMLElement;
	/** The empty space the closed book floats in. It also stands in for the book for keyboards and screen readers. */
	space: HTMLElement;
	/** The quote as real text, for screen readers. */
	quote: HTMLElement;
}

export async function mountBook(elements: BookElements, context: WebGL2RenderingContext, text: BookText) {
	const { host, space, quote } = elements;
	const canvas = context.canvas as HTMLCanvasElement;

	const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true });
	renderer.setClearColor(0x000000, 0);
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.toneMapping = NeutralToneMapping;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;

	const scene = new Scene();
	const camera = new PerspectiveCamera(FOV, 1, 1, 100);

	// A lit room for the gilt to reflect, and one warm lamp over the reader's shoulder.
	const pmrem = new PMREMGenerator(renderer);
	scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
	scene.environmentIntensity = 0.55;
	pmrem.dispose();
	const lamp = new DirectionalLight('#fff0d8', 2.1);
	lamp.position.set(-3, 5, 7);
	lamp.castShadow = true;
	lamp.shadow.mapSize.set(1024, 1024);
	lamp.shadow.radius = 4;
	lamp.shadow.bias = -0.0008;
	lamp.shadow.normalBias = 0.02;
	Object.assign(lamp.shadow.camera, { left: -3.6, right: 3.6, top: 3, bottom: -3, near: 2, far: 16 });
	scene.add(lamp, new AmbientLight('#fff1dc', 0.55));
	await breathe();

	// --- Build

	const font = await loadFont();
	const covers = coverMaps(font, text);
	await breathe();

	const leather = ({ map, surface, bump }: LeatherMaps) =>
		new MeshStandardMaterial({
			map,
			roughnessMap: surface,
			metalnessMap: surface,
			metalness: 1,
			bumpMap: bump,
			bumpScale: 1.6,
		});
	const mesh = (geometry: BufferGeometry, material: Material) => {
		const m = new Mesh(geometry, material);
		m.castShadow = m.receiveShadow = true;
		return m;
	};

	/** Everything, with the spine's front hinge up its middle axis. */
	const volume = new Group();

	const frontCover = new Group();
	frontCover.position.z = DEPTH / 2;
	const marbled = mesh(
		new PlaneGeometry(PAGE.w, PAGE.h).rotateY(Math.PI).translate(PAGE.w / 2 + 0.02, 0, -0.003),
		new MeshStandardMaterial({ map: marbledTexture(), roughness: 0.6 }),
	);
	frontCover.add(mesh(boardGeometry(), leather(covers.front)), marbled);

	const backCover = mesh(boardGeometry(true).scale(1, 1, -1), leather(covers.back));
	backCover.position.z = -DEPTH / 2;
	// Mirroring in z turned its triangles inside out.
	flip(backCover.geometry);

	const spineLeather = leather(covers.spine);
	const cap = mesh(spineCapGeometry(), new MeshStandardMaterial({ color: '#43190f', roughness: 0.7 }));
	// Hinged on the back cover, so it can fold down behind the pages.
	const spine = new Group();
	spine.position.z = -DEPTH / 2 - COVER.thick;
	const spineParts = new Group();
	spineParts.position.z = -spine.position.z;
	spineParts.add(mesh(spineGeometry(), spineLeather), cap);
	spine.add(spineParts);
	volume.add(frontCover, backCover, spine);
	await breathe();

	const blockDepth = DEPTH - 0.03;
	const top = blockDepth / 2;
	volume.add(mesh(blockGeometry(blockDepth), new MeshStandardMaterial({ map: pageEdgeTexture(), roughness: 0.9 })));

	const paper = (map: MeshStandardMaterial['map'], side: typeof FrontSide | typeof BackSide = FrontSide) =>
		new MeshStandardMaterial({ map, roughness: 0.92, side });
	const quotePage = mesh(
		new PlaneGeometry(PAGE.w, PAGE.h).translate(PAGE.w / 2, 0, top + 0.001),
		paper(quoteTexture(font, text.quote)),
	);
	volume.add(quotePage);

	const blank = blankTexture();
	const leaves = Array.from({ length: LEAVES }, (_, i) => {
		const geometry = leafGeometry();
		const last = i === LEAVES - 1;
		const recto = mesh(geometry, paper(blank));
		const verso = mesh(geometry, paper(last ? frontispieceTexture() : blank, BackSide));
		verso.castShadow = false;
		// The geometry moves every frame; skip keeping its bounds up to date.
		recto.frustumCulled = verso.frustumCulled = false;
		const leaf = new Group();
		leaf.position.z = top + 0.002 * (LEAVES - i + 1);
		leaf.add(recto, verso);
		volume.add(leaf);
		return geometry;
	});

	const ribbon = mesh(ribbonGeometry(), new MeshStandardMaterial({ color: '#98291b', roughness: 0.85, side: DoubleSide }));
	ribbon.position.set(0.42, -PAGE.h / 2 + 0.02, 0.05);
	volume.add(ribbon);

	/** An unseen box round the book that the pointer is tested against. */
	const target = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
	target.visible = false;
	volume.add(target);

	const book = new Group();
	book.rotation.order = 'XYZ';
	book.add(volume);
	scene.add(book);

	const shadow = new Mesh(
		new PlaneGeometry(1, 1),
		new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, toneMapped: false }),
	);
	shadow.position.set(0, -1.98, -1.5);
	shadow.renderOrder = -1;
	scene.add(shadow);

	// --- Framing: the closed book fills the space it's given; the canvas is the whole hero.

	const view = { openScale: 1, openX: 0 };

	function frame() {
		const w = Math.max(1, host.clientWidth);
		const h = Math.max(1, host.clientHeight);
		const box = space.getBoundingClientRect();
		const hostBox = host.getBoundingClientRect();
		const unit = Math.min(box.height / 4, (w * 0.8) / 2.6); // pixels to one world unit
		const distance = h / unit / 2 / Math.tan((FOV * Math.PI) / 360);
		camera.position.z = distance;
		camera.near = Math.max(0.1, distance - 6);
		camera.far = distance + 6;
		camera.aspect = w / h;
		// Slides the picture so the book's middle lands in the middle of the space.
		const middleX = box.left - hostBox.left + box.width / 2;
		const middleY = box.top - hostBox.top + box.height / 2 - unit * 0.1;
		camera.setViewOffset(w, h, w / 2 - middleX, h / 2 - middleY, w, h);
		renderer.setSize(w, h, false);

		// Open, show the whole spread if it fits; on a phone, just the written page.
		const spread = (w * 0.92) / (unit * COVER.w * 2.1);
		const wide = spread > 0.85;
		view.openScale = wide ? Math.min(1.02, spread) : Math.min(1.12, (w * 0.84) / (unit * PAGE.w * 1.04));
		view.openX = wide ? 0 : -PAGE.w / 2;
	}

	// --- State and input

	const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	let time = 0;
	let open = false;
	/** 0 shut, 1 open. */
	let openness = 0;
	/** Where the closed book settles; whole turns add up as it's spun. */
	let restYaw = FRONT;
	const yaw: Spring = { x: reducedQuery.matches ? FRONT : FRONT - 2.4, v: 0 };
	const pitch: Spring = { x: REST_PITCH, v: 0 };
	const peek: Spring = { x: 0, v: 0 };
	const lean = { x: 0, y: 0 };
	let hovering = false;
	let drag: { id: number; x: number; y: number; moved: number; yaw: number; pitch: number; speed: number; at: number } | null = null;

	const nearestTurn = (angle: number) => Math.round(angle / TURN) * TURN;
	const showsBack = () => Math.cos(restYaw) < -0.1;

	/** The closest resting place to an angle: front, spine or back. */
	function settle(angle: number) {
		const turn = Math.floor(angle / TURN) * TURN;
		let best = turn + FRONT;
		for (const k of [-TURN, 0, TURN]) {
			for (const rest of [FRONT, SPINE, BACK]) {
				if (Math.abs(turn + k + rest - angle) < Math.abs(best - angle)) best = turn + k + rest;
			}
		}
		return best;
	}

	function update() {
		space.setAttribute('aria-expanded', String(open));
		quote.hidden = !open;
		wake();
	}

	const sounds = bookSounds();

	/** Plays whatever the book passed on its way from one openness to the next. */
	function hear(from: number, to: number) {
		const passed = (mark: number) => (from < mark && to >= mark) || (from >= mark && to < mark);
		if (to > from && passed(0.03)) sounds.open();
		if (to < from && passed(0.09)) sounds.close();
		// A page is heard as it lifts, a little before it's halfway over.
		for (let i = 0; i < LEAVES; i++) if (passed(leafStart(i) + LEAF_TURN * 0.35)) sounds.page(i);
	}

	function setOpen(value: boolean) {
		sounds.unlock();
		open = value;
		// Opening from the back brings the front round; closing leaves it there.
		restYaw = nearestTurn(yaw.x - FRONT) + FRONT;
		update();
	}

	function turnOver() {
		if (open) {
			setOpen(false);
			restYaw += BACK - FRONT;
		} else {
			const toBack = !showsBack();
			restYaw = (toBack ? BACK : FRONT + TURN) + Math.floor(restYaw / TURN) * TURN;
		}
		update();
	}

	const raycaster = new Raycaster();
	const point = new Vector2();
	function overBook(e: PointerEvent) {
		const box = canvas.getBoundingClientRect();
		point.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
		raycaster.setFromCamera(point, camera);
		return raycaster.intersectObject(target).length > 0;
	}

	const setCursor = () => (canvas.style.cursor = drag && drag.moved > CLICK_SLOP ? 'grabbing' : hovering ? 'pointer' : '');

	canvas.addEventListener('pointerdown', (e) => {
		if (e.button !== 0 || drag || !overBook(e)) return;
		// Keeps a drag from selecting the page's text. Touch scrolling is `touch-action`'s job.
		e.preventDefault();
		canvas.setPointerCapture(e.pointerId);
		drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, yaw: yaw.x, pitch: pitch.x, speed: 0, at: e.timeStamp };
		wake();
	});
	canvas.addEventListener('pointermove', (e) => {
		if (drag && e.pointerId === drag.id) {
			const dx = e.clientX - drag.x;
			const dy = e.clientY - drag.y;
			drag.moved += Math.hypot(dx, dy);
			const dt = Math.max(1, e.timeStamp - drag.at) / 1000;
			const step = dx * 0.009;
			drag.speed = mix(drag.speed, step / dt, 0.4);
			drag.yaw += step;
			drag.pitch = clamp(drag.pitch + dy * 0.006, -0.65, 0.75);
			// An open book only tilts: any further and there'd be nothing to read.
			if (open) {
				const facing = restYaw - FRONT;
				drag.yaw = clamp(drag.yaw, facing - 0.7, facing + 0.7);
			}
			Object.assign(drag, { x: e.clientX, y: e.clientY, at: e.timeStamp });
		} else if (!drag) {
			hovering = e.pointerType === 'mouse' && overBook(e);
		}
		setCursor();
	});
	const release = (e: PointerEvent, cancelled: boolean) => {
		if (!drag || e.pointerId !== drag.id) return;
		const { moved, yaw: angle, speed, at } = drag;
		drag = null;
		if (moved <= CLICK_SLOP) {
			if (!cancelled) setOpen(!open);
		} else if (!open) {
			// A flick carries on: aim for where it would have coasted to.
			const coast = e.timeStamp - at < 80 ? clamp(speed * 0.22, -2.6, 2.6) : 0;
			restYaw = settle(angle + coast);
			update();
		}
		setCursor();
	};
	canvas.addEventListener('pointerup', (e) => release(e, false));
	canvas.addEventListener('pointercancel', (e) => release(e, true));
	canvas.addEventListener('pointerleave', () => {
		hovering = false;
		setCursor();
	});
	window.addEventListener(
		'pointermove',
		(e) => {
			if (e.pointerType !== 'mouse') return;
			lean.x = (e.clientX / window.innerWidth) * 2 - 1;
			lean.y = (e.clientY / window.innerHeight) * 2 - 1;
		},
		{ passive: true },
	);
	// From the keyboard: Enter or Space opens and closes it, the side arrows turn it over.
	space.role = 'button';
	space.tabIndex = 0;
	space.ariaLabel = `A book, “${text.title}” by ${text.author}`;
	space.setAttribute('aria-controls', quote.id);
	space.addEventListener('click', () => setOpen(!open)); // Screen readers send a click.
	space.addEventListener('keydown', (e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			if (!e.repeat) setOpen(!open);
		} else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') turnOver();
		else return;
		e.preventDefault();
	});
	document.addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && open) setOpen(false);
	});

	// --- Animation

	function tick(dt: number) {
		const still = reducedQuery.matches;
		time += dt;
		const t = still ? 0 : time;

		const goal = open ? 1 : 0;
		const before = openness;
		if (still) {
			// It jumps straight there: one sound, not all of them at once.
			if (openness !== goal) {
				if (open) sounds.page(0);
				else sounds.close();
			}
			openness = goal;
		} else {
			openness = clamp(openness + (open ? dt / OPEN_SECONDS : -dt / CLOSE_SECONDS), 0, 1);
			hear(before, openness);
		}
		const settled = ease(openness * 1.35);

		// Which way it faces: the drag, or a rest it drifts gently about.
		const calm = 1 - 0.75 * settled;
		let toYaw = (open ? restYaw - FRONT : restYaw) + calm * (0.09 * Math.sin(t * 0.55) + (still ? 0 : lean.x * 0.1));
		let toPitch = (open ? 0.02 : REST_PITCH) + calm * (0.035 * Math.sin(t * 0.8 + 1) + (still ? 0 : lean.y * 0.07));
		if (drag && drag.moved > CLICK_SLOP) {
			toYaw = drag.yaw;
			toPitch = drag.pitch;
		}
		if (still) {
			yaw.x = toYaw;
			pitch.x = toPitch;
		} else {
			const [stiffness, damping] = drag ? [260, 30] : [30, 9];
			follow(yaw, toYaw, dt, stiffness, damping);
			follow(pitch, toPitch, dt, stiffness, damping);
		}

		// Under the pointer, the cover lifts a crack: it can be opened.
		const facingFront = Math.cos(yaw.x) > 0.3;
		follow(peek, hovering && !drag && !open && !still && facingFront ? 0.16 : 0, dt, 70, 13);

		const rise = still ? 1 : easeOutCubic(clamp((time - 0.1) / 1.8, 0, 1));
		const bob = 0.055 * Math.sin(t * 1.1) * calm;
		book.position.y = bob - 1.1 * (1 - rise);
		book.rotation.set(pitch.x, yaw.x, REST_ROLL * (1 - settled) + 0.012 * Math.sin(t * 0.7) * calm);
		book.scale.setScalar(mix(1, view.openScale, settled));
		volume.position.x = mix(-COVER.w / 2, view.openX, settled);
		canvas.style.opacity = String(still ? 1 : clamp(time / 0.7, 0, 1));

		frontCover.rotation.y = -(ease(openness / 0.62) * COVER_ANGLE + Math.max(0, peek.x) * (1 - settled));
		spine.scale.z = 1 - 0.24 * ease(openness / 0.4);
		leaves.forEach((geometry, i) => {
			bendLeaf(geometry, ease((openness - leafStart(i)) / LEAF_TURN), COVER_ANGLE - 0.012 * (i + 1));
		});
		ribbon.rotation.z = 0.05 * Math.sin(t * 1.3) - yaw.v * 0.05;

		target.scale.set(COVER.w * (1 + settled) + 0.2, COVER.h, DEPTH + 0.15);
		target.position.x = mix(COVER.w / 2 - 0.08, 0, settled);

		// The shadow is as wide as the book looks, and fainter as it floats up.
		const width = Math.abs(Math.cos(yaw.x)) * COVER.w * (1 + settled) + Math.abs(Math.sin(yaw.x)) * 0.8;
		shadow.scale.set(width * 1.5, 0.42, 1);
		shadow.position.x = settled * view.openX * view.openScale;
		(shadow.material as MeshBasicMaterial).opacity = rise * (0.9 - bob * 3);

		renderer.render(scene, camera);
	}

	/** Flips every triangle to face the other way, normals included. */
	function flip(geometry: BufferGeometry) {
		const position = geometry.getAttribute('position');
		const uv = geometry.getAttribute('uv');
		for (const attribute of [position, uv]) {
			const { array, itemSize } = attribute;
			for (let i = 0; i < attribute.count; i += 3) {
				for (let k = 0; k < itemSize; k++) {
					const a = (i + 1) * itemSize + k;
					const b = (i + 2) * itemSize + k;
					[array[a], array[b]] = [array[b], array[a]];
				}
			}
		}
		geometry.computeVertexNormals();
	}

	// --- Run only while the hero is on screen and the tab is visible. With reduced
	// motion nothing drifts, so it draws only while a pointer or a key is at work.

	let raf = 0;
	let last = 0;
	let onScreen = true;
	let failed = false;
	let quiet = 0;

	function loop(now: number) {
		raf = 0;
		tick(Math.min((now - last) / 1000, 1 / 20));
		last = now;
		quiet = reducedQuery.matches && !drag ? quiet + 1 : 0;
		if (quiet < 3) schedule();
	}
	function schedule() {
		if (!raf && onScreen && !document.hidden && !failed) raf = requestAnimationFrame(loop);
	}
	function wake() {
		quiet = 0;
		if (!raf) last = performance.now();
		schedule();
	}
	function pause() {
		cancelAnimationFrame(raf);
		raf = 0;
	}
	function fail() {
		failed = true;
		pause();
		quote.hidden = false;
		space.removeAttribute('role');
		space.removeAttribute('tabindex');
		host.dataset.state = 'fallback';
	}

	canvas.addEventListener('webglcontextlost', (e) => {
		e.preventDefault();
		fail();
	});
	renderer.debug.onShaderError = fail;

	// Compiles the shaders off the main thread where the browser can.
	await breathe();
	frame();
	await renderer.compileAsync(scene, camera);
	if (failed) return;

	const resize = new ResizeObserver(() => {
		frame();
		wake();
	});
	resize.observe(host);
	resize.observe(space);
	new IntersectionObserver(([entry]) => {
		onScreen = entry.isIntersecting;
		if (onScreen) wake();
		else pause();
	}).observe(host);
	document.addEventListener('visibilitychange', () => (document.hidden ? pause() : wake()));
	reducedQuery.addEventListener('change', wake);

	update();
	tick(0);
	if (!failed) host.dataset.state = 'ready';
}
