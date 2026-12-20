/**
 * The parts of the résumé that aren't experience or projects: education,
 * awards, certificates and skills. Taken from the LinkedIn profile in docs/.
 */

export interface Education {
	degree: string;
	school: string;
	startDate: Date;
	endDate: Date;
	grade: string;
}

export const education: Education[] = [
	{
		degree: 'Bachelor of Computer Science',
		school: 'Multimedia University',
		startDate: new Date('2024-08-01'),
		endDate: new Date('2026-08-01'),
		grade: 'CGPA 3.98',
	},
	{
		degree: 'Diploma in Information Technology',
		school: 'Multimedia University',
		startDate: new Date('2022-05-01'),
		endDate: new Date('2024-07-01'),
		grade: 'CGPA 3.96',
	},
];

export interface Award {
	title: string;
	/** Who gave it, or the event it came from. */
	from: string;
	year: number;
	link?: { label: string; url: string };
}

export const awards: Award[] = [
	{
		title: 'Top 10 in the Mini Hackathon',
		from: 'Cloudflare Developer Connect x DevOps Malaysia',
		year: 2026,
	},
	{
		title: 'Participant',
		from: 'Cursor x Anthropic Hackathon, Cursor Malaysia',
		year: 2025,
	},
	{
		title: 'MMU Merit Scholarship',
		from: 'Multimedia University',
		year: 2024,
	},
	{
		title: 'Top 10 team with Heco',
		from: 'Sustainable Smart City Hackathon, Taylor’s University',
		year: 2023,
		link: { label: 'Heco on GitHub', url: 'https://github.com/Tharshen2124/Heco' },
	},
];

export interface Certificate {
	name: string;
	issuer: string;
	/** Left out where LinkedIn shows no date. */
	date?: Date;
	url: string;
}

export const certificates: Certificate[] = [
	{
		name: 'Claude Code 101',
		issuer: 'Anthropic',
		date: new Date('2026-06-01'),
		url: 'https://verify.skilljar.com/c/t7bf3tpx242r',
	},
	{
		name: 'Introduction to Agent Skills',
		issuer: 'Anthropic',
		date: new Date('2026-05-01'),
		url: 'https://verify.skilljar.com/c/vwag4s2g8vns',
	},
	{
		// A Udemy course certificate, not the AWS exam itself.
		name: 'Ultimate AWS Certified Solutions Architect Associate 2026',
		issuer: 'Udemy course',
		url: 'https://www.udemy.com/certificate/UC-b2a3ff7d-c54f-40ef-9460-4418c6b1c70e/',
	},
	{
		name: 'Data Manipulation with pandas',
		issuer: 'DataCamp',
		date: new Date('2025-10-01'),
		url: 'https://www.datacamp.com/completed/statement-of-accomplishment/course/4f1c4c62e7ce48f2b0f30d98c19cd8f624f80923',
	},
	{
		name: 'Introduction to Apache Kafka',
		issuer: 'DataCamp',
		date: new Date('2025-03-01'),
		url: 'https://www.datacamp.com/completed/statement-of-accomplishment/course/57a61a8696727b8781dd7af4a99f6ef5c3cb53b4',
	},
	{
		name: 'Intermediate Python',
		issuer: 'DataCamp',
		date: new Date('2025-03-01'),
		url: 'https://www.datacamp.com/completed/statement-of-accomplishment/course/1233cd54e1b14dccc67b308753861a1d88c55807',
	},
	{
		name: 'Introduction to Python',
		issuer: 'DataCamp',
		date: new Date('2025-03-01'),
		url: 'https://www.datacamp.com/completed/statement-of-accomplishment/course/cba4416844631d9db792062ef11b16d25e87ee60',
	},
	{
		name: 'Getting Started with MongoDB Atlas',
		issuer: 'MongoDB',
		date: new Date('2023-09-01'),
		url: 'https://learn.mongodb.com/c/71pdh5RPR3aA4GnjxO786A',
	},
	{
		name: 'Conduct UX Research and Test Early Concepts',
		issuer: 'Coursera',
		date: new Date('2023-07-01'),
		url: 'https://www.coursera.org/account/accomplishments/certificate/6ES6ZRT93FBB',
	},
	{
		name: 'Foundations of User Experience (UX) Design',
		issuer: 'Coursera',
		date: new Date('2023-03-01'),
		url: 'https://www.coursera.org/account/accomplishments/certificate/MPQ4LZANGSK5',
	},
];

/** Only tools used in the internships and projects on this site. */
export const skills: { group: string; items: string[] }[] = [
	{
		group: 'Infrastructure',
		items: [
			'AWS',
			'Kubernetes',
			'Terraform',
			'Docker',
			'Argo CD',
			'Envoy Gateway',
			'cert-manager',
			'Cloudflare Tunnel',
			'CI/CD pipelines',
		],
	},
	{
		group: 'Observability',
		items: ['OpenTelemetry', 'VictoriaMetrics', 'VictoriaLogs', 'VictoriaTraces', 'Grafana'],
	},
	{
		group: 'Software',
		items: [
			'Go',
			'TypeScript',
			'Java with Spring Boot',
			'Python',
			'React',
			'Next.js',
			'Ruby on Rails',
		],
	},
];
