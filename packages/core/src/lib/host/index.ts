// @kneadui/core/host: the host port (AD-5). It imports no host SDK and knows no host by name;
// @kneadui/host's adapters fill it in through createKneadHost(), and a page with none gets the
// plain-web default.
export { plainWebHost, setKneadHost, systemTheme, useKneadHost } from './context.svelte.js';
export { createKneadHost } from './create.svelte.js';
export {
	isKneadHostCapability,
	kneadHostCapabilities,
	kneadHostColors,
	mergeViewState
} from './normalise.js';
export type {
	KneadDisplayMode,
	KneadDownload,
	KneadHaptic,
	KneadHostAdapter,
	KneadHostCapability,
	KneadHostChangeKey,
	KneadHostColor,
	KneadHostColors,
	KneadHostContext,
	KneadHostController,
	KneadHostEvents,
	KneadHostPort,
	KneadHostReport,
	KneadHostResult,
	KneadHostSize,
	KneadModelContext,
	KneadToolCancelled,
	KneadToolInput,
	KneadToolResult,
	KneadViewState
} from './port.js';
