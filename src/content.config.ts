import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

const experience = defineCollection({
	loader: glob({ base: './src/content/experience', pattern: '**/*.md' }),
	schema: ({ image }) =>
		z.object({
			/** Headline shown in lists and on the entry page. */
			title: z.string(),
			role: z.string(),
			organization: z.string(),
			category: z.enum(['work', 'volunteer']),
			startDate: z.coerce.date(),
			/** Leave out for ongoing roles. */
			endDate: z.coerce.date().optional(),
			/** A highlight, worth showing first. */
			featured: z.boolean().default(false),
			location: z.string().optional(),
			/** Also the page's meta description, so kept within 160 characters. */
			summary: z.string().max(160),
			/** Two or three one-line results, listed under the role on the home page. */
			highlights: z.array(z.string()).default([]),
			skills: z.array(z.string()).default([]),
			links: z.array(z.object({ label: z.string(), url: z.url() })).default([]),
			/** From LinkedIn. The first opens the write-up; the rest follow the text. */
			photos: z
				.array(
					z.object({
						src: image(),
						alt: z.string(),
						caption: z.string(),
						/** Use this one for the link preview, where the first wouldn't survive the crop. */
						preview: z.boolean().default(false),
					}),
				)
				.default([]),
		}),
});

const projects = defineCollection({
	loader: file('./src/content/projects.yaml'),
	schema: ({ image }) =>
		z.object({
			/** Position in lists: the GitHub pinned order, then the rest from LinkedIn. */
			order: z.number(),
			name: z.string(),
			/** When work started. */
			startDate: z.coerce.date(),
			/** One or two sentences; the repository has the rest. */
			summary: z.string(),
			stack: z.array(z.string()).default([]),
			/** Left out where the code is private. */
			repo: z.url().optional(),
			site: z.url().optional(),
			/** Internal path to a related experience write-up. */
			writeup: z.string().optional(),
			image: z.object({ src: image(), alt: z.string() }).optional(),
		}),
});

export const collections = { experience, projects };
