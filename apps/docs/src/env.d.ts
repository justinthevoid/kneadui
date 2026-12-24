/// <reference types="astro/client" />

declare module 'virtual:knead-reference' {
	const reference: ReturnType<typeof import('../../../scripts/knead-reference.mjs').readReference>;
	const pages: ReturnType<typeof import('../../../scripts/knead-docs-pages.mjs').docsPages>;
	const rules: Record<string, { title: string; rule: string; prevents: string }>;
	export { reference, pages, rules };
}
