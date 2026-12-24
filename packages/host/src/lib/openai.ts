// ChatGPT's additions on `window.openai`, read live. This is the only frame code outside the
// adapter that touches it (AD-5): widget state, and the `openai:set_globals` event ChatGPT sends
// when its globals change. Each function reads `window.openai` afresh when called; nothing here
// is reactive, so the adapter keeps `canSaveWidgetState()`'s answer in `$state`, refreshed at
// creation, once connected and on every `openai:set_globals` (`onGlobalsChange`).

/** The part of `window.openai` Knead uses. */
interface OpenAiGlobals {
	readonly widgetState?: unknown;
	setWidgetState?(state: unknown): unknown;
}

function globals(): OpenAiGlobals | undefined {
	if (typeof window === 'undefined') return undefined;
	const openai = (window as unknown as { openai?: unknown }).openai;
	return openai && typeof openai === 'object' ? (openai as OpenAiGlobals) : undefined;
}

/** Whether ChatGPT keeps widget state here (`window.openai.setWidgetState` is a function). */
export function canSaveWidgetState(): boolean {
	return typeof globals()?.setWidgetState === 'function';
}

/** ChatGPT's widget state as it holds it now, or `undefined`. */
export function readWidgetState(): unknown {
	return globals()?.widgetState;
}

/** Writes the whole widget state; resolves once ChatGPT took it. */
export async function writeWidgetState(state: unknown): Promise<void> {
	const openai = globals();
	if (typeof openai?.setWidgetState !== 'function')
		throw new Error('ChatGPT keeps no widget state here.');
	await openai.setWidgetState(state);
}

/**
 * Calls `listener` with the widget state each time ChatGPT changes its globals and the change
 * carries it (or, when the event says nothing, with what `window.openai` holds then). Returns the
 * unsubscribe.
 */
export function onWidgetStateChange(listener: (state: unknown) => void): () => void {
	if (typeof window === 'undefined') return () => {};
	const handle = (event: Event) => {
		const detail = (event as CustomEvent<{ globals?: Record<string, unknown> }>).detail;
		const changed = detail?.globals;
		if (changed && typeof changed === 'object') {
			if (Object.hasOwn(changed, 'widgetState')) listener(changed.widgetState);
			return;
		}
		listener(readWidgetState());
	};
	window.addEventListener('openai:set_globals', handle);
	return () => window.removeEventListener('openai:set_globals', handle);
}

/** Calls `listener` on every `openai:set_globals` event. Returns the unsubscribe. */
export function onGlobalsChange(listener: () => void): () => void {
	if (typeof window === 'undefined') return () => {};
	const handle = () => listener();
	window.addEventListener('openai:set_globals', handle);
	return () => window.removeEventListener('openai:set_globals', handle);
}
