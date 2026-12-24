// Knead's docs site. Static, with live examples as Svelte islands on the built packages.
import starlight from '@astrojs/starlight';
import svelte from '@astrojs/svelte';
import { defineConfig } from 'astro/config';
import { docsBase, docsPages } from '../../scripts/knead-docs-pages.mjs';
import kneadDocs, { contents } from './integration.mjs';

const { guides, parts, templates } = docsPages(contents);

export default defineConfig({
	// Without an address there is no sitemap and no canonical link.
	...(docsBase && { site: docsBase }),
	outDir: './dist/site',
	telemetry: false,
	integrations: [
		svelte(),
		kneadDocs(),
		starlight({
			title: 'Knead UI',
			// In this order: layers.css puts Knead's layers before Starlight's (AD-16).
			customCss: [
				'./src/styles/layers.css',
				'@kneadui/core/structure.css',
				'@kneadui/theme-knead/theme.css',
				'./src/styles/site.css'
			],
			// Code blocks are set up in ec.config.mjs.
			components: Object.fromEntries(
				['ThemeProvider', 'Header', 'SiteTitle', 'PageTitle', 'Hero', 'Footer'].map((name) => [
					name,
					`./src/components/${name}.astro`
				])
			),
			favicon: '/favicon.svg',
			sidebar: [
				{ label: 'Guides', items: guides.map(({ path }) => path.slice(1, -1)) },
				{
					label: 'Templates',
					items: [{ label: 'All templates', link: '/templates/' }, ...templates]
				},
				{ label: 'Parts', items: [{ label: 'All parts', link: '/parts/' }] },
				...Object.entries(parts).map(([label, items]) => ({ label, items })),
				{
					label: 'Reference',
					items: [
						'tokens',
						'entries',
						'types',
						'motion',
						'host-port',
						'host-adapters',
						'rules'
					].map((page) => `reference/${page}`)
				}
			]
		})
	]
});
