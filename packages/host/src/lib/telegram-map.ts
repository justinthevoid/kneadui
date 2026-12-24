// How a Telegram Mini App's `WebApp` object maps onto Knead's host port. Pure functions, no DOM,
// so the mapping is tested on its own. The object, its version gates and its limits are Telegram's:
// https://core.telegram.org/bots/webapps
import type { ColorMode } from '@kneadui/core';
import type { KneadHostCapability, KneadHostColor, KneadHostReport } from '@kneadui/core/host';

/** Pixels Telegram asks content to keep clear of, by side. */
export interface TelegramInsets {
	readonly top: number;
	readonly right: number;
	readonly bottom: number;
	readonly left: number;
}

type StorageCallback<T> = (error: unknown, value?: T) => void;

/** The part of `window.Telegram.WebApp` Knead uses. Any of it may be missing in an old client. */
export interface TelegramWebApp {
	/** The signed launch data, for the app's server to check. */
	readonly initData?: string;
	/** The Bot API version the user's Telegram supports, such as `8.0`. */
	readonly version?: string;
	/** The Telegram app: `ios`, `android`, `tdesktop`, `web`…; `unknown` outside Telegram. */
	readonly platform?: string;
	readonly colorScheme?: string;
	readonly themeParams?: Readonly<Record<string, unknown>>;
	readonly viewportHeight?: number;
	readonly viewportStableHeight?: number;
	readonly safeAreaInset?: Partial<TelegramInsets>;
	readonly contentSafeAreaInset?: Partial<TelegramInsets>;
	ready?(): void;
	expand?(): void;
	onEvent?(event: string, handler: () => void): void;
	offEvent?(event: string, handler: () => void): void;
	openLink?(url: string): void;
	/** Whether a vertical swipe on the page closes or minimizes the Mini App. */
	readonly isVerticalSwipesEnabled?: boolean;
	enableVerticalSwipes?(): unknown;
	disableVerticalSwipes?(): unknown;
	readonly BackButton?: {
		show?(): unknown;
		hide?(): unknown;
		onClick?(handler: () => void): unknown;
		offClick?(handler: () => void): unknown;
	};
	readonly HapticFeedback?: {
		impactOccurred?(style: string): unknown;
		notificationOccurred?(type: string): unknown;
		selectionChanged?(): unknown;
	};
	readonly CloudStorage?: {
		getItem?(key: string, callback: StorageCallback<string>): unknown;
		setItem?(key: string, value: string, callback: StorageCallback<boolean>): unknown;
	};
}

/** The Bot API version each feature arrived in. */
export const telegramVersions = Object.freeze({
	openLink: '6.1',
	backButton: '6.1',
	haptics: '6.1',
	cloudStorage: '6.9',
	verticalSwipes: '7.7'
});

/** The most characters CloudStorage keeps in one value. */
export const cloudValueLimit = 4096;

/** The CloudStorage key the view state is kept under (A-Z, a-z, 0-9, `_` and `-` only). */
export const cloudKey = 'knead-view-state';

/** Whether a client's Bot API version is at least another: number by number, so 6.10 is past 6.9. */
export function versionAtLeast(version: unknown, minimum: string): boolean {
	if (typeof version !== 'string' || !/^\d+(\.\d+)*$/.test(version)) return false;
	const have = version.split('.').map(Number);
	const need = minimum.split('.').map(Number);
	for (let i = 0; i < Math.max(have.length, need.length); i++) {
		const difference = (have[i] ?? 0) - (need[i] ?? 0);
		if (difference !== 0) return difference > 0;
	}
	return true;
}

/**
 * Whether Telegram is really around the page. Its script makes the `WebApp` object in any browser,
 * with the platform `unknown` and no launch data.
 */
export function insideTelegram(webApp: TelegramWebApp | undefined): webApp is TelegramWebApp {
	if (!webApp || typeof webApp !== 'object') return false;
	const { initData, platform } = webApp;
	return (
		(typeof initData === 'string' && initData !== '') ||
		(typeof platform === 'string' && platform !== '' && platform !== 'unknown')
	);
}

/** Whether the client has CloudStorage: its version, and the methods themselves. */
export function hasCloudStorage(webApp: TelegramWebApp): boolean {
	return (
		versionAtLeast(webApp.version, telegramVersions.cloudStorage) &&
		typeof webApp.CloudStorage?.getItem === 'function' &&
		typeof webApp.CloudStorage.setItem === 'function'
	);
}

/**
 * What the client offers, from its version and from the methods being there. `keepsViewState` is
 * whether CloudStorage has answered: the version alone doesn't keep anything. Telegram has no
 * conversation, tools or frame size for the page to ask for, so those are never offered.
 */
export function capabilitiesOf(
	webApp: TelegramWebApp,
	keepsViewState: boolean
): Partial<Record<KneadHostCapability, boolean>> {
	const { version, BackButton: back, HapticFeedback: haptics } = webApp;
	return {
		openLink:
			versionAtLeast(version, telegramVersions.openLink) && typeof webApp.openLink === 'function',
		viewState: keepsViewState,
		floatingPanels: true,
		haptics:
			versionAtLeast(version, telegramVersions.haptics) &&
			typeof haptics?.impactOccurred === 'function',
		back:
			versionAtLeast(version, telegramVersions.backButton) &&
			typeof back?.show === 'function' &&
			typeof back.hide === 'function' &&
			typeof back.onClick === 'function',
		// Without the reading, the app's own setting couldn't be told from Knead's.
		holdSwipes:
			versionAtLeast(version, telegramVersions.verticalSwipes) &&
			typeof webApp.isVerticalSwipesEnabled === 'boolean' &&
			typeof webApp.enableVerticalSwipes === 'function' &&
			typeof webApp.disableVerticalSwipes === 'function'
	};
}

const pixels = (value: unknown): number =>
	typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

/**
 * What to keep clear on each side: the device's safe area plus what Telegram's own controls cover
 * inside it (the content safe area). Both arrived in Bot API 8.0 and are 0 before.
 */
export function insetsOf(webApp: TelegramWebApp): TelegramInsets {
	const side = (name: keyof TelegramInsets) =>
		pixels(webApp.safeAreaInset?.[name]) + pixels(webApp.contentSafeAreaInset?.[name]);
	return { top: side('top'), right: side('right'), bottom: side('bottom'), left: side('left') };
}

/** The user's language from the launch data, or `undefined` (the port then uses the browser's). */
export function localeOf(initData: unknown): string | undefined {
	if (typeof initData !== 'string') return undefined;
	try {
		const user = JSON.parse(new URLSearchParams(initData).get('user') ?? 'null') as unknown;
		const code = (user as { language_code?: unknown } | null)?.language_code;
		return typeof code === 'string' && code !== '' ? code : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Which theme parameters give each Knead colour role, the first one sent winning. The raised
 * surface is Telegram's section colour, what its own cards are drawn in, and the page colour in
 * clients older than 7.0; tones and danger stay the theme's.
 */
export const telegramColorParams = Object.freeze({
	bg: ['section_bg_color', 'bg_color'],
	'surface-muted': ['secondary_bg_color'],
	text: ['text_color'],
	'text-muted': ['subtitle_text_color', 'hint_color'],
	border: ['section_separator_color'],
	accent: ['button_color'],
	'on-accent': ['button_text_color'],
	focus: ['accent_text_color', 'link_color']
} as const satisfies Partial<Record<KneadHostColor, readonly string[]>>);

/** Telegram's colours by Knead role, as given (core's port checks each value). */
export function colorsOf(themeParams: unknown): Partial<Record<KneadHostColor, string>> {
	const colors: Partial<Record<KneadHostColor, string>> = {};
	if (!themeParams || typeof themeParams !== 'object') return colors;
	const given = themeParams as Readonly<Record<string, unknown>>;
	for (const [role, names] of Object.entries(telegramColorParams)) {
		const value = names.map((name) => given[name]).find((color) => typeof color === 'string');
		if (value !== undefined) colors[role as KneadHostColor] = value as string;
	}
	return colors;
}

/** What Telegram shows now, copied, since its object changes in place. */
export interface TelegramLook {
	/** The context for the port, view state aside. */
	readonly report: KneadHostReport;
	readonly insets: TelegramInsets;
	/** The visible height as it is this moment, moving while the user drags; `undefined` if not said. */
	readonly viewportHeight: number | undefined;
}

/**
 * Reads the `WebApp` object. The port's height is the stable one, so a layout doesn't refit while
 * the user drags the Mini App up or down. A Mini App is a page of its own, never a card in a
 * conversation, so its one display mode is `fullscreen`. Telegram gives no width: the port measures.
 */
export function lookOf(webApp: TelegramWebApp): TelegramLook {
	const insets = insetsOf(webApp);
	const stable = pixels(webApp.viewportStableHeight);
	const scheme = webApp.colorScheme;
	return {
		report: {
			theme: scheme === 'light' || scheme === 'dark' ? (scheme as ColorMode) : undefined,
			locale: localeOf(webApp.initData),
			displayMode: 'fullscreen',
			displayModes: ['fullscreen'],
			height: stable > 0 ? { kind: 'exact', px: stable } : undefined,
			bottomInset: insets.bottom,
			colors: colorsOf(webApp.themeParams)
		},
		insets,
		viewportHeight: pixels(webApp.viewportHeight) || undefined
	};
}

/** The view state in a stored value: a JSON object, else empty. */
export function viewStateOf(stored: unknown): Readonly<Record<string, unknown>> {
	if (typeof stored !== 'string') return {};
	try {
		const state = JSON.parse(stored) as unknown;
		return state && typeof state === 'object' && !Array.isArray(state)
			? (state as Record<string, unknown>)
			: {};
	} catch {
		return {};
	}
}
