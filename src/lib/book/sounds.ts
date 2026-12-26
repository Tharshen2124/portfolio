/**
 * The book's sounds: the cover, the pages and the close. They're recordings of
 * a real book, from Kenney's "RPG Audio" pack (kenney.nl), which is CC0.
 */
import closeUrl from '../../assets/sounds/close.m4a?url';
import openUrl from '../../assets/sounds/open.m4a?url';
import pageOneUrl from '../../assets/sounds/page-1.m4a?url';
import pageTwoUrl from '../../assets/sounds/page-2.m4a?url';

/** Each file, and a volume that evens the recordings out and keeps them all soft. */
const FILES = {
	open: [openUrl, 1.5],
	close: [closeUrl, 0.3],
	pageOne: [pageOneUrl, 1.7],
	pageTwo: [pageTwoUrl, 1.1],
} as const;

type Name = keyof typeof FILES;

export function bookSounds() {
	const clips = new Map<Name, AudioBuffer>();
	let output: AudioContext | undefined;

	function play(name: Name, rate = 1) {
		const clip = clips.get(name);
		if (!clip || output?.state !== 'running') return;
		const source = output.createBufferSource();
		source.buffer = clip;
		source.playbackRate.value = rate;
		const volume = output.createGain();
		volume.gain.value = FILES[name][1];
		source.connect(volume).connect(output.destination);
		source.start();
	}

	return {
		/**
		 * Fetches and decodes ahead of time, so the first page is on cue. An offline
		 * context may do that before a click; if any of it fails, the book is just silent.
		 */
		load() {
			for (const name of Object.keys(FILES) as Name[]) {
				fetch(FILES[name][0])
					.then((response) => response.arrayBuffer())
					.then((data) => new OfflineAudioContext(1, 1, 48000).decodeAudioData(data))
					.then((clip) => clips.set(name, clip))
					.catch(() => {});
			}
		},
		/** Browsers only allow sound after a click or a key press: call this from one. */
		unlock() {
			try {
				output ??= new AudioContext();
				if (output.state !== 'running') output.resume().catch(() => {});
			} catch {
				// No Web Audio here.
			}
		},
		open: () => play('open'),
		close: () => play('close'),
		/** One page turning. Each has its own recording and pitch, so a run of them never sounds looped. */
		page: (i: number) => play(i % 2 ? 'pageTwo' : 'pageOne', 0.92 + 0.07 * ((i * 3) % 4)),
	};
}
