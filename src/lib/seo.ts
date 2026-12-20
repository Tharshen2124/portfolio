import { getImage } from 'astro:assets';
import { site } from '../data/site';
import avatar from '../assets/tharshen-avatar.jpg';

/** JSON-LD object; kept loose since schema.org shapes vary per type. */
export type JsonLd = Record<string, unknown>;

/** Stable id so other schemas can point at the Person without repeating it. */
export const personId = `${site.url}/#person`;

/**
 * Public path of a page. With `build.format: 'file'`, `Astro.url` includes the
 * `.html` filename at build time (`/experience.html`), but it's served at `/experience`.
 */
export function pagePath(url: URL): string {
	return url.pathname.replace(/(\/index)?\.html$/, '').replace(/\/$/, '') || '/';
}

export function absoluteUrl(path: string): string {
	return new URL(path, site.url).href;
}

export function personSchema(image?: string): JsonLd {
	return {
		'@type': 'Person',
		'@id': personId,
		name: site.name,
		url: site.url,
		...(image && { image }),
		description: site.description,
		jobTitle: site.jobTitle,
		affiliation: { '@type': 'CollegeOrUniversity', ...site.university },
		knowsAbout: site.knowsAbout,
		sameAs: Object.values(site.links),
	};
}

/** Wraps one or more schemas in a single `@graph` document. */
export function graph(...nodes: JsonLd[]): JsonLd {
	return { '@context': 'https://schema.org', '@graph': nodes };
}

/** The link-preview card: the home page's hero, shot by `npm run og-image`. */
export const previewImage = {
	url: absoluteUrl('/og-image.jpg'),
	width: 1200,
	height: 630,
	alt: '“Hi! I’m Tharshen.” above a glowing brown figure rising from the bottom of the frame',
};

/** Square avatar used for the Person schema. */
export async function defaultImage() {
	const image = await getImage({ src: avatar, width: 400, height: 400, format: 'jpg' });
	return { url: absoluteUrl(image.src), width: 400, height: 400, alt: `Portrait of ${site.name}` };
}
