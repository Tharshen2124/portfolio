import type { APIRoute } from 'astro';
import { site } from '../data/site';
import { awards, certificates, education, skills } from '../data/resume';
import { getExperience, hasWriteup } from '../lib/experience';
import { formatDay, formatMonth, formatRange } from '../lib/format';
import { getSubstackFeed } from '../lib/substack';
import { getRecentProjects } from '../lib/projects';
import { absoluteUrl } from '../lib/seo';

/** Site overview for LLMs, following https://llmstxt.org. */
export const GET: APIRoute = async () => {
	const experience = await getExperience();
	const projects = await getRecentProjects();
	const { posts } = await getSubstackFeed();

	const entry = (e: (typeof experience)[number]) => {
		const text = `${e.data.role}, ${e.data.organization} (${formatRange(e.data.startDate, e.data.endDate)}). ${e.data.summary}`;
		return hasWriteup(e)
			? `- [${e.data.title}](${absoluteUrl(`/experience/${e.id}.md`)}): ${text}`
			: `- ${text}`;
	};

	const body = [
		`# ${site.name}`,
		'',
		`> ${site.description}`,
		'',
		`${site.name} (Tharshen) is a backend software engineer at ${site.employer.name} in ${site.location.region}, Malaysia, who studied Computer Science at ${site.university.name}. Tharshen interned as a full stack engineer at iFAST Global Hub AI and as a web engineer at MoneyLion, led IT Society and Hackerspace MMU as President, and directed BarCamp Cyberjaya 2024. These days Tharshen is learning observability with OpenTelemetry and the VictoriaMetrics stack, and Kubernetes, through personal projects.`,
		'',
		`The home page (${absoluteUrl('/')}) holds the whole résumé. Each experience write-up has its own page under /experience/, and a plain-Markdown copy linked below.`,
		'',
		'## Work experience',
		'',
		...experience.filter((e) => e.data.category === 'work').map(entry),
		'',
		'## Leadership and volunteering',
		'',
		...experience.filter((e) => e.data.category === 'volunteer').map(entry),
		'',
		'## Projects',
		'',
		...projects.map(
			({ data }) =>
				`- ${data.repo ? `[${data.name}](${data.repo})` : data.name}: ${data.summary.replace(/\s+/g, ' ')} Stack: ${data.stack.join(', ')}.${data.site ? ` Live: ${data.site}` : ''}`,
		),
		'',
		'## Education',
		'',
		...education.map(
			({ degree, school, startDate, endDate, grade }) =>
				`- ${degree}, ${school} (${formatRange(startDate, endDate)}), ${grade}`,
		),
		'',
		'## Skills',
		'',
		...skills.map(({ group, items }) => `- ${group}: ${items.join(', ')}`),
		'',
		'## Awards',
		'',
		...awards.map(({ title, from, year }) => `- ${title}, ${from} (${year})`),
		'',
		'## Certificates',
		'',
		...certificates.map(
			({ name, issuer, date, url }) => `- [${name}](${url}), ${issuer}${date ? ` (${formatMonth(date)})` : ''}`,
		),
		'',
		'## Writing',
		'',
		...(posts.length > 0
			? posts.map((post) => `- [${post.title}](${post.url}): ${formatDay(post.date)}`)
			: [`- [Blog on Substack](${site.substackUrl})`]),
		'',
		'## Links',
		'',
		`- [Home](${absoluteUrl('/')})`,
		`- [GitHub](${site.links.github})`,
		`- [LinkedIn](${site.links.linkedin})`,
		`- [Substack](${site.links.substack})`,
		`- [X](${site.links.x})`,
		`- [RedNote](${site.links.rednote})`,
		'',
	].join('\n');

	return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
