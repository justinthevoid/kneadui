// Hydrates the server-rendered page into #knead-web, with the URL the server rendered it for.
import { hydrate } from 'svelte';
import { match } from './routes.ts';

const route = match(location.pathname);
const target = document.getElementById('knead-web');
if (route && target) {
	void route.load().then(({ default: Page }) => {
		hydrate(Page, { target, props: { url: new URL(location.href) } });
	});
}
