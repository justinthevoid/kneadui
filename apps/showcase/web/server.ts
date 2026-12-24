// The server-render entry: renders one request's page, or null when no page answers its path.
import { render as renderPage } from 'svelte/server';
import { match } from './routes.ts';

export interface Rendered {
	readonly status: number;
	/** The page's `<svelte:head>` content. */
	readonly head: string;
	readonly body: string;
	/** Stylesheet URLs the page's module graph imports. */
	readonly css: string[];
}

/**
 * Renders the page for `url`. `cssOf` gives the stylesheets for a page's manifest key; the
 * built server passes one that reads the client manifest, the dev server none.
 */
export async function render(
	url: URL,
	cssOf: (key: string) => string[] = () => []
): Promise<Rendered | null> {
	const route = match(url.pathname);
	if (!route) return null;
	const { default: Page } = await route.load();
	const { head, body } = await renderPage(Page, { props: { url } });
	return { status: 200, head, body, css: cssOf(route.key) };
}
