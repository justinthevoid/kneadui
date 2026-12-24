// A fake of ChatGPT's `window.openai` for the browser tests, installed only in the framed pages
// (the widget and the probe), never in the stub host: widget state, a `setWidgetState` that keeps
// what it is given, records it and sends `openai:set_globals` as ChatGPT does.
import type { BrowserContext } from '@playwright/test';

/** The paths of the frames ChatGPT would host. */
const framed = String.raw`/(?:probe|widget)/index\.html$`;

/** Installs the fake in every framed page of the context, starting from `widgetState`. */
export async function fakeOpenai(context: BrowserContext, widgetState: unknown = null) {
	await context.addInitScript(
		({ initial, pattern }) => {
			if (!new RegExp(pattern).test(location.pathname)) return;
			const writes: unknown[] = [];
			const openai = {
				widgetState: initial as unknown,
				async setWidgetState(state: unknown) {
					writes.push(state);
					openai.widgetState = state;
					window.dispatchEvent(
						new CustomEvent('openai:set_globals', { detail: { globals: { widgetState: state } } })
					);
				}
			};
			Object.assign(window, { openai, openaiFake: { writes } });
		},
		{ initial: widgetState, pattern: framed }
	);
}

/**
 * The widget state the fake starts from in pages loaded from now on (a reload, say), as ChatGPT
 * would hand back what the widget saved. Added after `fakeOpenai`, so it runs after it.
 */
export async function seedWidgetState(context: BrowserContext, widgetState: unknown) {
	await context.addInitScript((state) => {
		const openai = (window as unknown as { openai?: { widgetState: unknown } }).openai;
		if (openai) openai.widgetState = state;
	}, widgetState);
}
