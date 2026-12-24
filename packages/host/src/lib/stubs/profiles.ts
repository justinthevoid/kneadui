// What each stub host reports and offers. Pure data, read by the stubs and by the tests that check
// them. Values marked as placeholders stand in until the real hosts are measured;
// offers nobody has verified stay off, so a part takes its
// fallback rather than trusting a guess.
import type { KneadHostCapability, KneadHostReport } from '@kneadui/core/host';

/** The hosts there is a stub of. */
export const kneadHostStubNames = Object.freeze([
	'chatgpt',
	'claude-inline',
	'claude-fullscreen',
	'codex',
	'telegram',
	'plain-web'
] as const);

export type KneadHostStubName = (typeof kneadHostStubNames)[number];

export interface KneadHostStubProfile {
	/** What the stub reports at the start; a field left out falls back as the port's rules say. */
	readonly report: KneadHostReport;
	/** What the stub offers, from the closed list. */
	readonly capabilities: readonly KneadHostCapability[];
	/** The report fields that are placeholders until the host is measured. */
	readonly placeholders: readonly (keyof KneadHostReport)[];
}

/** Freezes a literal all the way down, so no test can change a profile every later stub shares. */
function deepFreeze<T>(value: T): T {
	if (value && typeof value === 'object') {
		for (const item of Object.values(value)) deepFreeze(item);
		Object.freeze(value);
	}
	return value;
}

export const kneadHostStubProfiles: Readonly<Record<KneadHostStubName, KneadHostStubProfile>> =
	deepFreeze<Record<KneadHostStubName, KneadHostStubProfile>>({
		// ChatGPT desktop's sidebar entrypoint at 2560x1440 (measured 2026-11-15): fullscreen and
		// nothing else, so no mode to switch to; a capped width and height. It reports a bottom
		// inset of 0 while its message box floats over the frame, so this is what the adapter's port
		// gives: the composer clearance (an estimate). Drafts and widget state are ChatGPT's additions.
		chatgpt: {
			report: {
				theme: 'light',
				locale: 'en-US',
				displayMode: 'fullscreen',
				displayModes: ['fullscreen'],
				width: { kind: 'max', px: 1992 },
				height: { kind: 'max', px: 996 },
				bottomInset: 112,
				viewState: {}
			},
			capabilities: [
				'callTool',
				'sendMessage',
				'draftMessage',
				'openLink',
				'updateModelContext',
				'reportSize',
				'viewState',
				'floatingPanels'
			],
			placeholders: ['bottomInset', 'locale']
		},
		// Claude inline: a fixed width and a capped height; no popovers inline (Claude's docs).
		'claude-inline': {
			report: {
				theme: 'light',
				locale: 'en-GB',
				displayMode: 'inline',
				displayModes: ['inline', 'fullscreen'],
				width: { kind: 'exact', px: 720 },
				height: { kind: 'max', px: 600 },
				bottomInset: 0
			},
			capabilities: [
				'callTool',
				'sendMessage',
				'openLink',
				'requestDisplayMode',
				'downloadFile',
				'reportSize'
			],
			placeholders: ['width', 'height', 'locale']
		},
		// Claude fullscreen (also what its side panel reports): fixed both ways, its message box over
		// the bottom, no floating panels (Claude's design guidelines).
		'claude-fullscreen': {
			report: {
				theme: 'dark',
				locale: 'en-GB',
				displayMode: 'fullscreen',
				displayModes: ['inline', 'fullscreen'],
				width: { kind: 'exact', px: 640 },
				height: { kind: 'exact', px: 900 },
				bottomInset: 112
			},
			capabilities: [
				'callTool',
				'sendMessage',
				'openLink',
				'requestDisplayMode',
				'downloadFile',
				'reportSize'
			],
			placeholders: ['width', 'height', 'bottomInset', 'locale']
		},
		// The Codex desktop app, inline: a capped width and no height. It documents no ban on floating
		// panels, so its full screen has them; the port keeps them out of the card.
		codex: {
			report: {
				theme: 'dark',
				locale: 'de-DE',
				displayMode: 'inline',
				displayModes: ['inline', 'fullscreen'],
				width: { kind: 'max', px: 880 },
				bottomInset: 0
			},
			capabilities: [
				'callTool',
				'sendMessage',
				'openLink',
				'requestDisplayMode',
				'reportSize',
				'floatingPanels'
			],
			placeholders: ['width', 'locale']
		},
		// A Telegram Mini App on a phone, on a client new enough for everything the adapter maps: a page
		// of its own at a stable height, Telegram's width not given (measured), CloudStorage, haptics
		// and a Back button. No tools and no conversation.
		telegram: {
			report: {
				theme: 'light',
				locale: 'en',
				displayMode: 'fullscreen',
				displayModes: ['fullscreen'],
				height: { kind: 'exact', px: 760 },
				bottomInset: 34,
				viewState: {}
			},
			capabilities: ['openLink', 'viewState', 'floatingPanels', 'haptics', 'back', 'holdSwipes'],
			placeholders: ['height', 'bottomInset', 'locale']
		},
		// The plain web, as core's default: it reports nothing (system theme, browser locale, inline,
		// measured size, no inset) and offers what a browser does by itself.
		'plain-web': {
			report: { displayModes: ['inline'], bottomInset: 0 },
			capabilities: ['openLink', 'downloadFile', 'floatingPanels'],
			placeholders: []
		}
	});
