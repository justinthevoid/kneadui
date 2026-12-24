import { getContext, setContext } from 'svelte';
import { createKneadHost } from './create.svelte.js';
import type { KneadDownload, KneadHostAdapter, KneadHostPort } from './port.js';

export { systemTheme } from './create.svelte.js';

// Only the context key and the plain-web default are shared between requests: the default reads
// the system and the window, and holds listeners only in the browser (its port registers none on
// the server); an adapter's port is set per component tree.
const hostKey = Symbol('Knead UI host');

/** URL schemes a download may use; anything else (`javascript:` above all) is refused. */
const downloadProtocols = ['data:', 'blob:', 'http:', 'https:'];

/**
 * Downloads through a temporary `<a download>`, from a Blob, text, or a `data:`, `blob:`, http or
 * https URL. Throws on any other URL, so the port resolves `failed`.
 */
function download(file: KneadDownload): void {
	const link = document.createElement('a');
	link.download = file.name;
	let objectUrl: string | undefined;
	if ('url' in file) {
		const url = new URL(file.url, location.href);
		if (!downloadProtocols.includes(url.protocol))
			throw new Error('Only data, blob, http and https URLs download.');
		link.href = url.href;
		// A cross-origin URL ignores `download` and navigates: into a new tab, never over the app.
		link.target = '_blank';
	} else {
		const blob =
			file.data instanceof Blob
				? file.data
				: new Blob([file.data], { type: file.mimeType ?? 'text/plain' });
		objectUrl = URL.createObjectURL(blob);
		link.href = objectUrl;
	}
	link.rel = 'noopener';
	link.style.display = 'none';
	document.body.append(link);
	try {
		link.click();
	} finally {
		link.remove();
		// Revoked after the click has had its turn to start the download.
		if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
	}
}

/**
 * The plain web, with no host around the page: it reports nothing (system theme, browser locale,
 * inline, measured size, no inset, no view state, no colours) and offers what a browser can do by
 * itself.
 */
const plainWebAdapter: KneadHostAdapter = {
	report: () => undefined,
	capabilities: () => ({ openLink: true, downloadFile: true, floatingPanels: true }),
	async openLink(url) {
		window.open(url, '_blank', 'noopener,noreferrer');
	},
	async downloadFile(file) {
		download(file);
	}
};

/**
 * The plain web, with no host around the page: the system theme, the browser's locale, inline,
 * the measured size, no inset; it can open a link, download a file and show floating panels.
 */
export const plainWebHost: KneadHostPort = createKneadHost(plainWebAdapter).port;

/** The host port set by the nearest ancestor, or the plain-web default when no adapter is set. */
export function useKneadHost(): KneadHostPort {
	return getContext<KneadHostPort | undefined>(hostKey) ?? plainWebHost;
}

/** Sets the host port for this component and its descendants. Call during component setup. */
export function setKneadHost(port: KneadHostPort): KneadHostPort {
	return setContext(hostKey, port);
}
