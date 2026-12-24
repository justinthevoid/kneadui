// Core is packaged by svelte-package and checked by svelte-check; it has no SvelteKit app.
/** @type {{ compilerOptions: import('svelte/compiler').CompileOptions }} */
const config = {
	// Force runes mode for Knead's own components. Can be removed in svelte 6.
	compilerOptions: { runes: true }
};

export default config;
