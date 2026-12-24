// The widget has no SvelteKit app. svelte-check reads this; the Vite build passes the same
// options inline in vite.config.ts.
/** @type {{ compilerOptions: import('svelte/compiler').CompileOptions }} */
const config = {
	compilerOptions: { runes: true }
};

export default config;
