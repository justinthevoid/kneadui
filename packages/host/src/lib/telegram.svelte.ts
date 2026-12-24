// The Telegram Mini App adapter (AD-5, AD-13): one session per frame with the Telegram app around
// the page. It reads what the page provides and loads nothing: `window.Telegram.WebApp` when the
// page includes Telegram's script, else Telegram's own events (telegram-webview.ts). The look is
// mapped onto Knead's host port and kept current, the offers come from the client's version, and
// view state goes to CloudStorage, or stays in memory for the visit where that isn't available.
import { createKneadHost, type KneadHostPort, type KneadViewState } from '@kneadui/core/host';
import {
	capabilitiesOf,
	cloudKey,
	cloudValueLimit,
	hasCloudStorage,
	insideTelegram,
	lookOf,
	viewStateOf,
	type TelegramInsets,
	type TelegramLook
} from './telegram-map.js';
import { connectTelegramWebView, pageWebApp } from './telegram-webview.js';

export interface TelegramHostOptions {
	/** Opens the Mini App to its full height. `true` by default. */
	readonly expand?: boolean;
}

export interface TelegramConnection {
	/** The host port, live: it follows every change Telegram sends. */
	readonly port: KneadHostPort;
	/** The user's Telegram app and the Bot API version it supports; `undefined` outside Telegram. */
	readonly hostInfo: { readonly platform: string; readonly version: string } | undefined;
	/**
	 * Telegram's signed launch data, for the app's own server to check; empty outside Telegram. It
	 * signs the user in, so keep it out of parts, view state and anything a model reads.
	 */
	readonly initData: string;
	/**
	 * What to keep clear on each side: the device's safe area plus Telegram's own controls; live. The
	 * port's `bottomInset` is its bottom; the others matter when the Mini App is fullscreen.
	 */
	readonly insets: TelegramInsets;
	/**
	 * The visible height right now, which moves while the user drags the Mini App; live. The port's
	 * `height` is the stable one.
	 */
	readonly viewportHeight: number | undefined;
	/**
	 * `true` once connected and the saved view state has been read (or given up on); `false` outside
	 * Telegram. Never rejects. Until then the port keeps no view state.
	 */
	readonly ready: Promise<boolean>;
	/** Ends the session; a later `connectTelegramHost()` makes a new one. */
	close(): void;
}

/** How long CloudStorage may take to answer: old clients can drop a request without a word. */
const cloudTimeout = 8000;

const changes = ['themeChanged', 'viewportChanged', 'safeAreaChanged', 'contentSafeAreaChanged'];
const noInsets: TelegramInsets = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });

/** The frame's one session (AD-13): a second call returns it. */
let current: TelegramConnection | undefined;

/** One CloudStorage call as a promise: its error rejects, and so does silence. */
function answered<T>(ask: (callback: (error: unknown, value?: T) => void) => void) {
	return new Promise<T | undefined>((resolve, reject) => {
		const timer = setTimeout(
			() => reject(new Error("Telegram's CloudStorage didn't answer.")),
			cloudTimeout
		);
		const settle = (act: () => void) => {
			clearTimeout(timer);
			act();
		};
		try {
			ask((error, value) =>
				settle(() => (error ? reject(new Error(String(error))) : resolve(value)))
			);
		} catch (error) {
			settle(() => reject(error));
		}
	});
}

/** Something Telegram should do whose failure changes nothing for the app. */
function attempt(what: string, action: () => void) {
	try {
		action();
	} catch (error) {
		console.warn(`Knead: Telegram didn't ${what}.`, error);
	}
}

/**
 * Connects this page to the Telegram app around it. Outside Telegram the port keeps the plain-web
 * context and offers nothing, so every action resolves `unsupported`; that is logged once and
 * nothing throws.
 */
export function connectTelegramHost(options: TelegramHostOptions = {}): TelegramConnection {
	if (current) return current;

	const provided = pageWebApp();
	const webView = insideTelegram(provided) ? undefined : connectTelegramWebView();
	const found = webView?.webApp ?? provided;
	const webApp = insideTelegram(found) ? found : undefined;

	let look = $state.raw<TelegramLook | undefined>(webApp && lookOf(webApp));
	// `loading` until CloudStorage has answered: a save before that would overwrite what it holds.
	let kept = $state<'loading' | 'cloud' | 'memory'>('loading');
	let viewState = $state.raw<KneadViewState>({});
	let closed = false;

	/** Knead turned the swipes off, so Knead turns them back on. */
	let swipesHeld = false;

	const offers = () => (webApp ? capabilitiesOf(webApp, kept === 'cloud') : {});

	const host = createKneadHost({
		report: () => look && { ...look.report, viewState },
		capabilities: offers,
		viewStateInMemory: () => kept === 'memory',
		async openLink(url) {
			if (!/^https?:/i.test(url)) throw new Error('Telegram opens only http and https links.');
			webApp?.openLink?.(url);
		},
		async saveViewState(state) {
			const text = JSON.stringify(state);
			if (kept === 'cloud') {
				if (text.length > cloudValueLimit)
					throw new Error(
						`The view state is ${text.length} characters; Telegram keeps at most ${cloudValueLimit}.`
					);
				const stored = await answered<boolean>((callback) =>
					webApp?.CloudStorage?.setItem?.(cloudKey, text, callback)
				);
				if (stored === false) throw new Error("Telegram didn't keep the view state.");
			}
			viewState = viewStateOf(text);
		},
		haptic(kind) {
			const haptics = webApp?.HapticFeedback;
			switch (kind) {
				case 'light':
				case 'medium':
				case 'heavy':
					haptics?.impactOccurred?.(kind);
					break;
				case 'success':
				case 'warning':
				case 'error':
					haptics?.notificationOccurred?.(kind);
					break;
				case 'selection':
					haptics?.selectionChanged?.();
			}
		},
		backButton(shown) {
			if (shown) webApp?.BackButton?.show?.();
			else webApp?.BackButton?.hide?.();
		},
		holdSwipes(held) {
			// Off already is the app's own choice, and stays off.
			if (held && webApp?.isVerticalSwipesEnabled) {
				webApp.disableVerticalSwipes?.();
				swipesHeld = true;
			} else if (!held && swipesHeld) {
				swipesHeld = false;
				webApp?.enableVerticalSwipes?.();
			}
		}
	});

	const refresh = () => {
		if (webApp) look = lookOf(webApp);
	};
	const onBack = () => host.back();
	const hasBack = offers().back === true;

	async function load(app: NonNullable<typeof webApp>): Promise<boolean> {
		let state: KneadViewState | undefined;
		if (hasCloudStorage(app)) {
			try {
				state = viewStateOf(
					await answered<string>((callback) => app.CloudStorage?.getItem?.(cloudKey, callback))
				);
			} catch (error) {
				console.warn('Knead: view state is kept for this visit only.', error);
			}
		}
		if (closed) return false;
		if (state) viewState = state;
		kept = state ? 'cloud' : 'memory';
		return true;
	}

	let ready: Promise<boolean>;
	if (webApp) {
		for (const event of changes) webApp.onEvent?.(event, refresh);
		if (hasBack) {
			attempt('listen for its Back button', () => webApp.BackButton?.onClick?.(onBack));
			// A reload can leave the button showing with nobody to answer it.
			attempt('hide its Back button', () => webApp.BackButton?.hide?.());
		}
		attempt('take ready()', () => webApp.ready?.());
		if (options.expand !== false) attempt('expand the Mini App', () => webApp.expand?.());
		ready = load(webApp);
	} else {
		if (typeof window !== 'undefined')
			console.warn('Knead: no Telegram is around this page. It uses the plain-web host defaults.');
		ready = Promise.resolve(false);
	}

	const connection: TelegramConnection = {
		port: host.port,
		hostInfo: webApp && {
			platform: webApp.platform ?? 'unknown',
			version: webApp.version ?? 'unknown'
		},
		initData: webApp?.initData ?? '',
		get insets() {
			return look?.insets ?? noInsets;
		},
		get viewportHeight() {
			return look?.viewportHeight;
		},
		ready,
		close() {
			if (closed) return;
			closed = true;
			if (current === connection) current = undefined;
			host.close();
			if (webApp) {
				for (const event of changes) webApp.offEvent?.(event, refresh);
				if (hasBack)
					attempt('release its Back button', () => webApp.BackButton?.offClick?.(onBack));
			}
			webView?.close();
		}
	};
	// Never shared between requests on a server.
	if (typeof window !== 'undefined') current = connection;
	return connection;
}
