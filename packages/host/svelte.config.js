// Host is packaged by svelte-package and checked by tsc; it has no SvelteKit app.
/** @type {{ compilerOptions: import('svelte/compiler').CompileOptions }} */
const config = {
	// Runes for the adapter's .svelte.ts modules. Can be removed in svelte 6.
	compilerOptions: { runes: true }
};

export default config;
