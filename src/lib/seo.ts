import { getImage } from 'astro:assets';
import { site } from '../data/site';
import { awards, education } from '../data/resume';
import avatar from '../assets/tharshen-avatar.jpg';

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
		alternateName: site.shortName,
		url: site.url,
		...(image && { image }),
		description: site.description,
		jobTitle: site.jobTitle,
		affiliation: { '@type': 'CollegeOrUniversity', ...site.university },
		// The diploma is finished, so MMU is also where Tharshen is an alumnus.
		alumniOf: { '@type': 'CollegeOrUniversity', ...site.university },
		hasCredential: education.map(({ degree, school }) => ({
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

/** The link-preview card: the home page's hero, shot by `npm run og-image`. */
export const previewImage = {
	url: absoluteUrl('/og-image.jpg'),
	width: 1200,
	height: 630,
	alt: '“Hi! I’m Tharshen.” and a line about the DevOps and SRE roles he wants, above a glowing brown figure',
};

/** Square avatar used for the Person schema. */
export async function defaultImage() {
	const image = await getImage({ src: avatar, width: 400, height: 400, format: 'jpg' });
	return { url: absoluteUrl(image.src), width: 400, height: 400, alt: `Portrait of ${site.name}` };
}
