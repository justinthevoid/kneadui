// What the site's own pages say about the project, in one place.
import { pages, reference } from 'virtual:knead-reference';

export const repository = 'https://github.com/justinthevoid/kneadui';
export const install = 'npm install @kneadui/core @kneadui/theme-knead bits-ui';
export const version = reference.version;

/** The top bar. `under` marks a link as the current section. */
export const sections = [
	{ label: 'Docs', href: '/guides/install/', under: ['/guides/', '/reference/'] },
	{ label: 'Parts', href: '/parts/', under: ['/parts/'] },
	{ label: 'Templates', href: '/templates/', under: ['/templates/'] }
];

/** `/parts/button/` for `parts/button`, and its component's name for its preview. */
export const pathOf = (slug: string) => `/${slug}/`;
export const partCount = Object.values(pages.parts).flat().length;
