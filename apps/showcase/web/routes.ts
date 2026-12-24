// The plain-web site's pages: each pages/<path>/+page.svelte answers at /<path>, the lab's URLs.
// Every page receives the request URL as its `url` prop; pages that read the query declare it.
import type { Component } from 'svelte';

export type Page = Component<{ url: URL }>;

export interface Route {
	/** The page's path, with no trailing slash (`/` for the home page). */
	readonly path: string;
	/** The page's key in the client build's manifest, e.g. `pages/consumer/host/+page.svelte`. */
	readonly key: string;
	readonly load: () => Promise<{ default: Page }>;
}

const pages = import.meta.glob<{ default: Page }>('./pages/**/+page.svelte');

/** `./pages/consumer/host/+page.svelte` → `/consumer/host`; `./pages/+page.svelte` → `/`. */
export function pathOf(file: string): string {
	return file.slice('./pages'.length, -'/+page.svelte'.length) || '/';
}

export const routes: ReadonlyMap<string, Route> = new Map(
	Object.entries(pages).map(([file, load]) => {
		const path = pathOf(file);
		return [path, { path, key: file.slice('./'.length), load }];
	})
);

/** The route for a pathname; a trailing slash serves the same page. */
export function match(pathname: string): Route | undefined {
	const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
	return routes.get(path || '/');
}
