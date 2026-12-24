// Each part's own example, by page, for the pages that show many at once.
import type { AstroComponentFactory } from 'astro/runtime/server/index.js';

const found = import.meta.glob<{ default: AstroComponentFactory }>('./components/*Example.svelte', {
	eager: true
});
const examples = new Map(
	Object.entries(found).map(([file, { default: Example }]) => [
		file.replace(/^.*\/|Example\.svelte$/g, '').toLowerCase(),
		Example
	])
);

/** The example of a page such as `parts/text-field`. */
export function exampleOf(slug: string) {
	const Example = examples.get(slug.replace(/^.*\//, '').replaceAll('-', ''));
	if (!Example) throw new Error(`No example for ${slug}.`);
	return Example;
}
