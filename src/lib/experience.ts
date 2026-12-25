import { getCollection, type CollectionEntry } from 'astro:content';
import {
	absoluteUrl,
	breadcrumbSchema,
	graph,
	personId,
	personSchema,
	photoPreview,
	websiteId,
	type JsonLd,
	type PreviewImage,
} from './seo';

export type Experience = CollectionEntry<'experience'>;

/** Entries without a Markdown body are listed but have no write-up. */
export function hasWriteup(entry: Experience): boolean {
	return Boolean(entry.body?.trim());
}

/** The write-up's page, for entries that have one. */
export function experienceHref(entry: Experience): string | undefined {
	return hasWriteup(entry) ? `/experience/${entry.id}` : undefined;
}

/** All experience entries, most recent first. */
export async function getExperience(): Promise<Experience[]> {
	const entries = await getCollection('experience');
	return entries.sort((a, b) => b.data.startDate.getTime() - a.data.startDate.getTime());
}

export interface RoleGroup {
	/** The organisation without an edition year: "BarCamp Cyberjaya", not "BarCamp Cyberjaya 2024". */
	organization: string;
	/** Most recent first. */
	roles: Experience[];
	/** Holds at least one featured role. */
	featured: boolean;
}

/**
 * Volunteer roles grouped by organisation, the way LinkedIn stacks several
 * roles at one place. Featured organisations come first, then the most recent.
 */
export function groupByOrganization(entries: Experience[]): RoleGroup[] {
	const groups = new Map<string, RoleGroup>();
	for (const entry of entries) {
		const organization = entry.data.organization.replace(/\s+\d{4}$/, '');
		const group = groups.get(organization) ?? { organization, roles: [], featured: false };
		group.roles.push(entry);
		group.featured ||= entry.data.featured;
		groups.set(organization, group);
	}
	const latest = (group: RoleGroup) => Math.max(...group.roles.map((r) => r.data.startDate.getTime()));
	return [...groups.values()]
		.map((group) => ({
			...group,
			roles: group.roles.sort((a, b) => b.data.startDate.getTime() - a.data.startDate.getTime()),
		}))
		.sort((a, b) => Number(b.featured) - Number(a.featured) || latest(b) - latest(a));
}

/** Where an entry is listed on the home page, and the label of the link back to it. */
export function sectionFor(entry: Experience): { name: string; path: string; more: string } {
	return entry.data.category === 'work'
		? { name: 'Experience', path: '/#experience', more: 'See all experience' }
		: { name: 'Leadership', path: '/#leadership', more: 'See all leadership roles' };
}

/** The write-up's own link-preview picture, if it has a photo. */
export async function writeupPreview(entry: Experience): Promise<PreviewImage | undefined> {
	const { photos } = entry.data;
	const photo = photos.find(({ preview }) => preview) ?? photos[0];
	return photo && photoPreview(photo.src, photo.alt);
}

/** Article schema for a write-up page. */
export function writeupSchema(entry: Experience, image?: PreviewImage): JsonLd {
	const { title, organization, summary, skills } = entry.data;
	const path = `/experience/${entry.id}`;
	return graph(
		{
			'@type': 'Article',
			'@id': `${absoluteUrl(path)}#article`,
			url: absoluteUrl(path),
			mainEntityOfPage: absoluteUrl(path),
			headline: title,
			description: summary,
			...(image && { image: image.url }),
			author: { '@id': personId },
			isPartOf: { '@id': websiteId },
			about: { '@type': 'Organization', name: organization },
			keywords: skills.join(', '),
			inLanguage: 'en',
		},
		personSchema(),
		breadcrumbSchema([
			{ name: 'Home', path: '/' },
			{ name: title, path },
		]),
	);
}
