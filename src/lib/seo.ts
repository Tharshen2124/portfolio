import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import { site } from '../data/site';
import { awards, education } from '../data/resume';
import avatar from '../assets/tharshen-avatar.jpg';
import card from '../assets/og-image.jpg';

/** JSON-LD object; kept loose since schema.org shapes vary per type. */
export type JsonLd = Record<string, unknown>;

/** Stable ids so other schemas can point at the Person and site without repeating them. */
export const personId = `${site.url}/#person`;
export const websiteId = `${site.url}/#website`;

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
		alternateName: site.alternateNames,
		url: site.url,
		...(image && { image }),
		description: site.description,
		jobTitle: site.jobTitle,
		worksFor: { '@type': 'Organization', ...site.employer },
		alumniOf: { '@type': 'CollegeOrUniversity', ...site.university },
		hasCredential: education.filter(({ school }) => school === site.university.name).map(({ degree, school }) => ({
			'@type': 'EducationalOccupationalCredential',
			name: degree,
			credentialCategory: degree.startsWith('Bachelor') ? 'degree' : 'diploma',
			recognizedBy: { '@type': 'CollegeOrUniversity', name: school },
		})),
		address: {
			'@type': 'PostalAddress',
			addressRegion: site.location.region,
			addressCountry: site.location.countryCode,
		},
		knowsAbout: site.knowsAbout,
		award: awards
			.filter(({ title }) => title !== 'Participant')
			.map(({ title, from, year }) => `${title}, ${from} (${year})`),
		sameAs: Object.values(site.links),
	};
}

export function websiteSchema(): JsonLd {
	return {
		'@type': 'WebSite',
		'@id': websiteId,
		url: site.url,
		name: site.title,
		alternateName: site.alternateNames,
		inLanguage: 'en',
		author: { '@id': personId },
		publisher: { '@id': personId },
	};
}

export function breadcrumbSchema(items: { name: string; path: string }[]): JsonLd {
	return {
		'@type': 'BreadcrumbList',
		itemListElement: items.map(({ name, path }, i) => ({
			'@type': 'ListItem',
			position: i + 1,
			name,
			item: absoluteUrl(path),
		})),
	};
}

/** Wraps one or more schemas in a single `@graph` document. */
export function graph(...nodes: JsonLd[]): JsonLd {
	return { '@context': 'https://schema.org', '@graph': nodes };
}

export interface PreviewImage {
	url: string;
	width: number;
	height: number;
	alt: string;
}

/**
 * The default link-preview card: the home page's hero, shot by `npm run og-image`.
 * Its URL is fingerprinted, so apps that cache previews fetch a new card when it changes.
 */
export const previewImage: PreviewImage = {
	url: absoluteUrl(card.src),
	width: card.width,
	height: card.height,
	alt: `“Hi! I’m ${site.shortName}.” and “Backend software engineer at ${site.employer.name}”, beside a leather-bound book by ${site.name}`,
};

/** A photo cropped to the link-preview shape (1.91:1), as a JPEG every app can read. Never enlarged. */
export async function photoPreview(src: ImageMetadata, alt: string): Promise<PreviewImage> {
	const width = Math.min(1200, src.width);
	const height = Math.round((width * 630) / 1200);
	const image = await getImage({ src, width, height, fit: 'cover', format: 'jpg', quality: 80 });
	return { url: absoluteUrl(image.src), width, height, alt };
}

/** Square avatar used for the Person schema. */
export async function defaultImage() {
	const image = await getImage({ src: avatar, width: 400, height: 400, format: 'jpg' });
	return { url: absoluteUrl(image.src), width: 400, height: 400, alt: `Portrait of ${site.name}` };
}
