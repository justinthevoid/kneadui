// A stub of Telegram itself: the `window.Telegram.WebApp` object its script gives a Mini App, for
// tests of an app that runs on the Telegram adapter. It behaves as Telegram documents it
// (https://core.telegram.org/bots/webapps): members a client is too old for do nothing or throw,
// and CloudStorage has Telegram's limits. A test installs it before the app connects, then plays
// Telegram's side. For a part alone, `createHostStub('telegram')` is simpler.
import { cloudValueLimit, telegramVersions, versionAtLeast } from '../telegram-map.js';
import type { TelegramInsets, TelegramWebApp } from '../telegram-map.js';

/** Telegram's colours, near enough: the iOS light theme and the dark night one. */
const themes = {
	light: {
		bg_color: '#ffffff',
		secondary_bg_color: '#efeff4',
		section_bg_color: '#ffffff',
		text_color: '#000000',
		hint_color: '#8e8e93',
		subtitle_text_color: '#6d6d72',
		accent_text_color: '#007aff',
		link_color: '#007aff',
		button_color: '#007aff',
		button_text_color: '#ffffff',
		section_separator_color: '#c8c7cc'
	},
	dark: {
		bg_color: '#17212b',
		secondary_bg_color: '#232e3c',
		section_bg_color: '#17212b',
		text_color: '#f5f5f5',
		hint_color: '#708499',
		subtitle_text_color: '#8b9bab',
		accent_text_color: '#6ab3f3',
		link_color: '#6ab3f3',
		button_color: '#5288c1',
		button_text_color: '#ffffff',
		section_separator_color: '#111921'
	}
} as const;

export interface TelegramStubOptions {
	/** The Bot API version the client supports; `8.0` by default. */
	readonly version?: string;
	readonly platform?: string;
	readonly theme?: 'light' | 'dark';
	/** The visible height, in CSS pixels; 760 by default. */
	readonly height?: number;
	/** The launch data; a made-up, unsigned user by default. */
	readonly initData?: string;
	/** Where CloudStorage keeps its items: pass `sessionStorage` to test a reload. In memory by default. */
	readonly storage?: Pick<Storage, 'getItem' | 'setItem'>;
	/** What CloudStorage does: answers, answers with an error, or never answers. */
	readonly cloud?: 'works' | 'fails' | 'silent';
}

/** Something the app asked of Telegram, such as `BackButton.show`, with its arguments. */
export interface TelegramStubCall {
	readonly method: string;
	readonly args: readonly unknown[];
}

export interface TelegramStub {
	/** Puts the stub at `window.Telegram.WebApp`; returns the undo. */
	install(): () => void;
	/** Everything the app asked, in order. What the client is too old for is not in it. */
	readonly calls: readonly TelegramStubCall[];
	/** Whether Telegram's Back button shows. */
	readonly backShown: boolean;
	/** Whether a vertical swipe on the page would close or minimize the Mini App. */
	readonly verticalSwipes: boolean;
	/** Presses the Back button; nothing happens while it is hidden. */
	pressBack(): void;
	/** Switches the theme, optionally with other colours, as Telegram does live. */
	setTheme(theme: 'light' | 'dark', params?: Readonly<Record<string, string>>): void;
	/** Changes the visible height: while the user drags with `stable: false`. */
	setHeight(height: number, options?: { readonly stable?: boolean }): void;
	/** Changes the device's safe area, or the part Telegram's own controls cover. */
	setInsets(insets: {
		readonly safe?: Partial<TelegramInsets>;
		readonly content?: Partial<TelegramInsets>;
	}): void;
	/** Changes what CloudStorage does from now on. */
	setCloud(cloud: 'works' | 'fails' | 'silent'): void;
}

/** Makes a stub of the Telegram app around a Mini App. */
export function createTelegramStub(options: TelegramStubOptions = {}): TelegramStub {
	const version = options.version ?? '8.0';
	const items = new Map<string, string>();
	const storage = options.storage ?? {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value)
	};
	const handlers = new Map<string, Set<() => void>>();
	const calls: TelegramStubCall[] = [];
	const zero = { top: 0, right: 0, bottom: 0, left: 0 };
	let theme = options.theme ?? 'light';
	let params: Readonly<Record<string, string>> = themes[theme];
	let height = options.height ?? 760;
	let stableHeight = height;
	let safe: TelegramInsets = zero;
	let content: TelegramInsets = zero;
	let cloud = options.cloud ?? 'works';
	let backShown = false;
	let verticalSwipes = true;

	const supports = (feature: keyof typeof telegramVersions) =>
		versionAtLeast(version, telegramVersions[feature]);
	const record = (method: string, ...args: unknown[]) =>
		void calls.push(Object.freeze({ method, args: Object.freeze(args) }));
	const send = (event: string) => {
		for (const handler of [...(handlers.get(event) ?? [])]) handler();
	};
	const listen = (event: string, handler: () => void) =>
		void handlers.set(event, (handlers.get(event) ?? new Set()).add(handler));
	const unlisten = (event: string, handler: () => void) => {
		handlers.get(event)?.delete(handler);
	};
	/** Runs what the client is new enough for; an old one ignores it, as Telegram's script does. */
	const since =
		(feature: keyof typeof telegramVersions, method: string, act?: () => void) =>
		(...args: unknown[]) => {
			if (!supports(feature)) return;
			record(method, ...args);
			act?.();
		};

	/** Answers a CloudStorage call later, as Telegram's server does. */
	function answer<T>(
		key: string,
		callback: (error: unknown, value?: T) => void,
		act: () => T
	): void {
		if (!supports('cloudStorage')) throw new Error('WebAppMethodUnsupported');
		const mode = cloud;
		setTimeout(() => {
			if (mode === 'silent') return;
			if (mode === 'fails') return callback('STUB_ERROR');
			if (!/^[\w-]{1,128}$/.test(key)) return callback('KEY_INVALID');
			callback(null, act());
		}, 0);
	}

	const webApp: TelegramWebApp = {
		initData:
			options.initData ??
			new URLSearchParams({
				user: JSON.stringify({ id: 1, first_name: 'Stub', language_code: 'en' }),
				hash: 'stub'
			}).toString(),
		version,
		platform: options.platform ?? 'ios',
		get colorScheme() {
			return theme;
		},
		get themeParams() {
			return params;
		},
		get viewportHeight() {
			return height;
		},
		get viewportStableHeight() {
			return stableHeight;
		},
		get safeAreaInset() {
			return safe;
		},
		get contentSafeAreaInset() {
			return content;
		},
		ready: () => record('ready'),
		expand: () => record('expand'),
		onEvent: listen,
		offEvent: unlisten,
		openLink: (url) => record('openLink', url),
		get isVerticalSwipesEnabled() {
			return verticalSwipes;
		},
		enableVerticalSwipes: since(
			'verticalSwipes',
			'enableVerticalSwipes',
			() => (verticalSwipes = true)
		),
		disableVerticalSwipes: since(
			'verticalSwipes',
			'disableVerticalSwipes',
			() => (verticalSwipes = false)
		),
		BackButton: {
			show: since('backButton', 'BackButton.show', () => (backShown = true)),
			hide: since('backButton', 'BackButton.hide', () => (backShown = false)),
			onClick: (handler) => supports('backButton') && listen('backButtonClicked', handler),
			offClick: (handler) => unlisten('backButtonClicked', handler)
		},
		HapticFeedback: {
			impactOccurred: since('haptics', 'HapticFeedback.impactOccurred'),
			notificationOccurred: since('haptics', 'HapticFeedback.notificationOccurred'),
			selectionChanged: since('haptics', 'HapticFeedback.selectionChanged')
		},
		CloudStorage: {
			getItem: (key, callback) => answer(key, callback, () => storage.getItem(key) ?? ''),
			setItem(key, value, callback) {
				answer(key, callback, () => {
					if (value.length > cloudValueLimit) return false;
					record('CloudStorage.setItem', key, value);
					storage.setItem(key, value);
					return true;
				});
			}
		}
	};

	return {
		install() {
			const page = window as unknown as { Telegram?: { WebApp?: TelegramWebApp } };
			const before = page.Telegram;
			page.Telegram = { ...before, WebApp: webApp };
			return () => {
				page.Telegram = before;
			};
		},
		calls,
		get backShown() {
			return backShown;
		},
		get verticalSwipes() {
			return verticalSwipes;
		},
		pressBack() {
			if (backShown) send('backButtonClicked');
		},
		setTheme(next, colors) {
			theme = next;
			params = { ...themes[next], ...colors };
			send('themeChanged');
		},
		setHeight(next, { stable = true } = {}) {
			height = next;
			if (stable) stableHeight = next;
			send('viewportChanged');
		},
		setInsets(insets) {
			if (insets.safe) {
				safe = { ...safe, ...insets.safe };
				send('safeAreaChanged');
			}
			if (insets.content) {
				content = { ...content, ...insets.content };
				send('contentSafeAreaChanged');
			}
		},
		setCloud(next) {
			cloud = next;
		}
	};
}
