import { getCollection, type CollectionEntry } from 'astro:content';

export type Experience = CollectionEntry<'experience'>;

/** Entries without a Markdown body are listed but have no write-up. */
export function hasWriteup(entry: Experience): boolean {
	return Boolean(entry.body?.trim());
}

/** All experience entries, most recent first. */
export async function getExperience(): Promise<Experience[]> {
	const entries = await getCollection('experience');
	return entries.sort((a, b) => b.data.startDate.getTime() - a.data.startDate.getTime());
}
