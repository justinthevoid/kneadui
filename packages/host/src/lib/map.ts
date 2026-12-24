// How an MCP Apps host context maps onto Knead's host port. Pure functions, no SDK at run time
// (only its types), so the mapping is tested on its own.
import type {
	McpUiHostCapabilities,
	McpUiHostContext,
	McpUiMessageRequest,
	McpUiStyleVariableKey
} from '@modelcontextprotocol/ext-apps';
import type { ColorMode } from '@kneadui/core';
import type {
	KneadDisplayMode,
	KneadHostCapability,
	KneadHostColor,
	KneadHostReport,
	KneadToolResult
} from '@kneadui/core/host';

const displayModes: readonly KneadDisplayMode[] = ['inline', 'fullscreen', 'pip'];

const isDisplayMode = (value: unknown): value is KneadDisplayMode =>
	displayModes.includes(value as KneadDisplayMode);

const pixels = (value: unknown): number | undefined =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;

/** The host's theme, or `undefined` when it gives none (the port then follows the system). */
export function themeOf(context: McpUiHostContext | undefined): ColorMode | undefined {
	const theme = context?.theme;
	return theme === 'light' || theme === 'dark' ? theme : undefined;
}

/** The host's locale (BCP 47) as it gave it, or `undefined` (the port then uses the browser's). */
export function localeOf(context: McpUiHostContext | undefined): string | undefined {
	const locale = context?.locale;
	return typeof locale === 'string' && locale.trim() !== '' ? locale : undefined;
}

/** The current display mode; `inline` when the host gives none it knows. */
export function displayModeOf(context: McpUiHostContext | undefined): KneadDisplayMode {
	const mode = context?.displayMode;
	return isDisplayMode(mode) ? mode : 'inline';
}

/** The display modes the host offers; just the current one when it lists none. */
export function displayModesOf(context: McpUiHostContext | undefined): readonly KneadDisplayMode[] {
	const offered = Array.isArray(context?.availableDisplayModes)
		? [...new Set(context.availableDisplayModes.filter(isDisplayMode))]
		: [];
	return offered.length > 0 ? offered : [displayModeOf(context)];
}

/**
 * One container dimension: `exact` when the host fixes it (`width`, `height`), `max` when it only
 * caps it (`maxWidth`, `maxHeight`), `undefined` when it gives neither (the port then measures).
 */
export function sizeOf(
	context: McpUiHostContext | undefined,
	dimension: 'width' | 'height'
): KneadHostReport['width'] {
	const given = context?.containerDimensions as Record<string, unknown> | undefined;
	if (!given || typeof given !== 'object') return undefined;
	const exact = pixels(given[dimension]);
	if (exact !== undefined) return { kind: 'exact', px: exact };
	const max = pixels(given[dimension === 'width' ? 'maxWidth' : 'maxHeight']);
	return max === undefined ? undefined : { kind: 'max', px: max };
}

/**
 * How much ChatGPT's floating composer covers at the bottom of a fullscreen frame, in CSS px.
 * ChatGPT reports a bottom inset of 0 while its message box (about 90 px tall on desktop) floats
 * over the frame, so the port keeps this much clear: the box plus room for its bottom margin,
 * rounded up. It also clears the iPhone app's corner chat button (56 px, 16 px in). An estimate
 * from screenshots (2026-11-15); the real height and margin are still to be measured.
 */
export const chatgptComposerClearance = 112;

/** Whether the host is ChatGPT, by the name it gave at initialize. */
const isChatgpt = (hostName: string | undefined) =>
	typeof hostName === 'string' && /chatgpt/i.test(hostName);

/**
 * What the host covers at the bottom of the frame: the bottom safe-area inset, 0 when the host
 * gives none (MCP Apps carries no message-box height). ChatGPT in fullscreen covers more than it
 * reports, so there the inset is at least `chatgptComposerClearance`; this is the second place a
 * host's name decides anything, beside Claude's floating-panel ban.
 */
export function bottomInsetOf(
	context: McpUiHostContext | undefined,
	hostName?: string | undefined
): number {
	const reported = pixels(context?.safeAreaInsets?.bottom) ?? 0;
	if (isChatgpt(hostName) && displayModeOf(context) === 'fullscreen')
		return Math.max(reported, chatgptComposerClearance);
	return reported;
}

/** A partial context update merged over what the host said before; given fields replace. */
export function mergeContext(
	previous: McpUiHostContext | undefined,
	update: McpUiHostContext | undefined
): McpUiHostContext | undefined {
	if (!update) return previous;
	return { ...previous, ...update };
}

/** What the adapter knows when it works out the offers. */
export interface McpAppsOffersInput {
	/** Whether the frame is connected; nothing is offered before, or without, a host. */
	readonly connected: boolean;
	/** What the host said it supports at initialize. */
	readonly hostCapabilities: McpUiHostCapabilities | undefined;
	/** The host context, merged over its changes. */
	readonly context: McpUiHostContext | undefined;
	/** The host's name, as it gave it at initialize. */
	readonly hostName: string | undefined;
	/** The display modes this frame declared. */
	readonly frameModes: readonly KneadDisplayMode[];
	/** Whether ChatGPT's `window.openai.setWidgetState` is there. */
	readonly widgetState: boolean;
}

/**
 * Whether the host forbids panels floating over the frame in full screen too. Core's port already
 * keeps them out of every inline card. ext-apps has no field for the rest, so a name decides:
 * Claude allows "no floating panels" in full screen, which its side panel also reports
 * (https://claude.com/docs/connectors/building/mcp-apps/design-guidelines, read 2026-12-22). No
 * other host documents a ban.
 */
export function forbidsFloatingPanels(hostName: string | undefined): boolean {
	return typeof hostName === 'string' && /claude/i.test(hostName);
}

/**
 * The modes the frame could ask for: those both the host lists and the frame declared, other than
 * the current one.
 */
export function requestableModes(
	context: McpUiHostContext | undefined,
	frameModes: readonly KneadDisplayMode[]
): readonly KneadDisplayMode[] {
	const current = displayModeOf(context);
	const listed = Array.isArray(context?.availableDisplayModes)
		? context.availableDisplayModes.filter(isDisplayMode)
		: [];
	return [...new Set(listed)].filter((mode) => mode !== current && frameModes.includes(mode));
}

/** What the host offers, from what it reported; nothing until connected. */
export function capabilitiesOf(
	input: McpAppsOffersInput
): Partial<Record<KneadHostCapability, boolean>> {
	if (!input.connected) return {};
	const host = input.hostCapabilities ?? {};
	const message = host.message !== undefined;
	return {
		callTool: host.serverTools !== undefined,
		sendMessage: message,
		draftMessage: message && host.experimental?.['openai/message'] !== undefined,
		openLink: host.openLinks !== undefined,
		requestDisplayMode: requestableModes(input.context, input.frameModes).length > 0,
		updateModelContext: host.updateModelContext !== undefined,
		downloadFile: host.downloadFile !== undefined,
		reportSize: true,
		viewState: input.widgetState,
		floatingPanels: !forbidsFloatingPanels(input.hostName),
		haptics: false,
		back: false
	};
}

/**
 * A `ui/message` request's params: the text as the user's message, and for a draft ChatGPT's
 * `openai/message` meta, which puts it in the message box unsent. A draft's title goes on its text
 * as `openai/title`, which labels it there.
 */
export function messageParamsOf(
	text: string,
	draft: boolean,
	title?: string
): McpUiMessageRequest['params'] & { _meta?: Record<string, unknown> } {
	const label = draft && title ? { _meta: { 'openai/title': title } } : {};
	const params = { role: 'user' as const, content: [{ type: 'text' as const, text, ...label }] };
	return draft
		? { ...params, _meta: { 'openai/message': { target: 'active', send: false } } }
		: params;
}

const plainObject = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === 'object' && !Array.isArray(value);

/**
 * A tool result as the port hands it over: its content, structured content, error flag, and the
 * `_meta` the server sent the frame alone.
 */
export function toolResultOf(result: unknown): KneadToolResult {
	if (!result || typeof result !== 'object') return {};
	const { content, structuredContent, isError, _meta } = result as Record<string, unknown>;
	return {
		...(Array.isArray(content) ? { content } : {}),
		...(plainObject(structuredContent) ? { structuredContent } : {}),
		...(typeof isError === 'boolean' ? { isError } : {}),
		...(plainObject(_meta) ? { _meta } : {})
	};
}

/** The name of the tool whose call opened the frame, when the host says. */
export function toolNameOf(context: McpUiHostContext | undefined): string | undefined {
	const name = (context?.toolInfo as { tool?: { name?: unknown } } | undefined)?.tool?.name;
	return typeof name === 'string' && name !== '' ? name : undefined;
}

/** ChatGPT's deep link for the frame (`openai/deepLink`): only a path starting with `/`. */
export function deepLinkOf(context: McpUiHostContext | undefined): string | undefined {
	const given = context?.['openai/deepLink'];
	const url = given && typeof given === 'object' ? (given as { url?: unknown }).url : undefined;
	// A path on the host's own site: `//` would name another host, and URL parsing turns a
	// backslash into a slash and drops tabs and newlines, so neither may appear anywhere.
	if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) return undefined;
	return /[\\\u0000-\u001f\u007f]/.test(url) ? undefined : url;
}

/**
 * Which ext-apps style variable gives each Knead colour role. Only these: the surfaces step up
 * from the page in core's host mapping, the hover is derived, and tones and danger stay the
 * theme's.
 */
export const mcpAppsColorVariables = Object.freeze({
	bg: '--color-background-primary',
	'surface-muted': '--color-background-secondary',
	text: '--color-text-primary',
	'text-muted': '--color-text-secondary',
	border: '--color-border-primary',
	accent: '--color-background-inverse',
	'on-accent': '--color-text-inverse',
	focus: '--color-ring-primary'
} as const satisfies Partial<Record<KneadHostColor, McpUiStyleVariableKey>>);

/**
 * The host's colours by Knead role, from its `styles.variables`: strings only, as given (core's
 * port checks each value and drops what isn't a plain colour or `light-dark()`); `undefined` when
 * the host sends none.
 */
export function colorsOf(
	context: McpUiHostContext | undefined
): Partial<Record<KneadHostColor, string>> | undefined {
	const variables = context?.styles?.variables as Record<string, unknown> | undefined;
	if (!variables || typeof variables !== 'object') return undefined;
	const colors: Partial<Record<KneadHostColor, string>> = {};
	for (const [role, variable] of Object.entries(mcpAppsColorVariables)) {
		const value = Object.hasOwn(variables, variable) ? variables[variable] : undefined;
		if (typeof value === 'string') colors[role as KneadHostColor] = value;
	}
	return colors;
}
