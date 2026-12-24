// Telegram without its script. A page that doesn't load telegram-web-app.js still gets Telegram's
// launch data in its URL fragment and can exchange events with the app around it: this makes the
// small part of the `WebApp` object the adapter uses out of those, so a single-file Mini App needs
// nothing from the network. The events are documented at https://core.telegram.org/api/web-events
// and https://core.telegram.org/api/bots/webapps; CloudStorage's method names are the ones
// telegram-web-app.js sends.
import type { TelegramWebApp } from './telegram-map.js';

type ReceiveEvent = (eventType: string, eventData: unknown) => void;

interface TelegramWindow extends Window {
	Telegram?: { WebApp?: TelegramWebApp; WebView?: { receiveEvent?: ReceiveEvent } };
	TelegramGameProxy?: { receiveEvent?: ReceiveEvent };
	TelegramWebviewProxy?: { postEvent?(eventType: string, eventData: string): void };
}

/** Telegram's web client, the only page around this one that is listened to or told anything. */
const webClient = 'https://web.telegram.org';

/** The launch data is kept for the tab: a reload inside Telegram can lose the fragment. */
const keptLaunch = 'knead.telegram.launch';

/** `window.Telegram.WebApp`, when the page loaded Telegram's script. */
export function pageWebApp(): TelegramWebApp | undefined {
	return typeof window === 'undefined' ? undefined : (window as TelegramWindow).Telegram?.WebApp;
}

/** The launch data in a fragment: `#tgWebAppData=…`, or after a route's own `?`. */
export function launchParamsOf(hash: string): URLSearchParams {
	const text = hash.replace(/^#/, '');
	return new URLSearchParams(text.slice(text.indexOf('?') + 1));
}

function launchParams(): URLSearchParams {
	const params = launchParamsOf(location.hash);
	try {
		if (params.has('tgWebAppVersion')) sessionStorage.setItem(keptLaunch, params.toString());
		else return new URLSearchParams(sessionStorage.getItem(keptLaunch) ?? '');
	} catch {
		// No session storage: a reload just loses the launch data.
	}
	return params;
}

function parsed(text: unknown): unknown {
	try {
		return typeof text === 'string' ? JSON.parse(text) : undefined;
	} catch {
		return undefined;
	}
}

const record = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

/** Dark or light from the background's perceived brightness, as Telegram's script decides it. */
export function schemeOf(background: unknown): 'light' | 'dark' | undefined {
	const hex =
		typeof background === 'string' ? /^#([0-9a-f]{6})$/i.exec(background)?.[1] : undefined;
	if (!hex) return undefined;
	const [r, g, b] = [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
	return Math.sqrt(0.299 * r * r + 0.587 * g * g + 0.114 * b * b) < 120 ? 'dark' : 'light';
}

/** A `WebApp` object over Telegram's events, and how to stop listening. */
export interface TelegramWebView {
	readonly webApp: TelegramWebApp;
	close(): void;
}

/**
 * Connects to the Telegram app around this page through its events; `undefined` when the page
 * wasn't launched by Telegram or has no way to reach it.
 */
export function connectTelegramWebView(): TelegramWebView | undefined {
	if (typeof window === 'undefined') return undefined;
	const page = window as TelegramWindow;
	const launch = launchParams();
	const version = launch.get('tgWebAppVersion');
	const framed = page.parent !== page;
	if (!version || !(page.TelegramWebviewProxy || framed)) return undefined;

	const handlers = new Map<string, Set<() => void>>();
	const requests = new Map<string, (error: unknown, result?: unknown) => void>();
	const look: { -readonly [K in keyof TelegramWebApp]: TelegramWebApp[K] } = {
		themeParams: record(parsed(launch.get('tgWebAppThemeParams')))
	};

	function post(eventType: string, eventData: unknown = '') {
		if (page.TelegramWebviewProxy?.postEvent)
			page.TelegramWebviewProxy.postEvent(eventType, JSON.stringify(eventData));
		else page.parent.postMessage(JSON.stringify({ eventType, eventData }), webClient);
	}

	function emit(event: string) {
		for (const handler of [...(handlers.get(event) ?? [])]) handler();
	}

	function listen(event: string, handler: () => void) {
		handlers.set(event, (handlers.get(event) ?? new Set()).add(handler));
	}

	const receive: ReceiveEvent = (eventType, eventData) => {
		const data = record(eventData);
		switch (eventType) {
			case 'theme_changed':
				if (!data.theme_params) return;
				look.themeParams = record(data.theme_params);
				return emit('themeChanged');
			case 'viewport_changed':
				if (typeof data.height !== 'number') return;
				look.viewportHeight = data.height;
				if (data.is_state_stable === true) look.viewportStableHeight = data.height;
				return emit('viewportChanged');
			case 'safe_area_changed':
				look.safeAreaInset = data;
				return emit('safeAreaChanged');
			case 'content_safe_area_changed':
				look.contentSafeAreaInset = data;
				return emit('contentSafeAreaChanged');
			case 'back_button_pressed':
				return emit('backButtonClicked');
			case 'custom_method_invoked': {
				const answer = requests.get(String(data.req_id));
				requests.delete(String(data.req_id));
				return data.error ? answer?.(data.error) : answer?.(null, data.result);
			}
		}
	};

	function invoke(
		method: string,
		params: Readonly<Record<string, unknown>>,
		answer: (error: unknown, result?: unknown) => void
	) {
		// Unlike any from before a reload, whose late answers may still arrive.
		const request = `${Date.now()}-${Math.random()}`;
		requests.set(request, answer);
		post('web_app_invoke_custom_method', { req_id: request, method, params });
	}

	// The apps call one of these two; the web client posts messages.
	const webView = page.Telegram?.WebView;
	const gameProxy = page.TelegramGameProxy;
	page.Telegram = { ...page.Telegram, WebView: { ...webView, receiveEvent: receive } };
	page.TelegramGameProxy = { ...gameProxy, receiveEvent: receive };
	const onMessage = (event: MessageEvent) => {
		if (event.source !== page.parent || event.origin !== webClient) return;
		const { eventType, eventData } = record(parsed(event.data));
		if (typeof eventType === 'string') receive(eventType, eventData);
	};
	if (framed) page.addEventListener('message', onMessage);

	// Telegram starts with them on, and tells the page nothing of them.
	let verticalSwipes = true;
	const setVerticalSwipes = (allowed: boolean) => {
		verticalSwipes = allowed;
		post('web_app_setup_swipe_behavior', { allow_vertical_swipe: allowed });
	};

	const webApp: TelegramWebApp = {
		initData: launch.get('tgWebAppData') ?? '',
		version,
		platform: launch.get('tgWebAppPlatform') ?? 'unknown',
		get colorScheme() {
			return schemeOf(look.themeParams?.bg_color);
		},
		get themeParams() {
			return look.themeParams;
		},
		get viewportHeight() {
			return look.viewportHeight;
		},
		get viewportStableHeight() {
			return look.viewportStableHeight;
		},
		get safeAreaInset() {
			return look.safeAreaInset;
		},
		get contentSafeAreaInset() {
			return look.contentSafeAreaInset;
		},
		ready: () => post('web_app_ready'),
		expand: () => post('web_app_expand'),
		onEvent: listen,
		offEvent: (event, handler) => handlers.get(event)?.delete(handler),
		openLink: (url) => post('web_app_open_link', { url }),
		get isVerticalSwipesEnabled() {
			return verticalSwipes;
		},
		enableVerticalSwipes: () => setVerticalSwipes(true),
		disableVerticalSwipes: () => setVerticalSwipes(false),
		BackButton: {
			show: () => post('web_app_setup_back_button', { is_visible: true }),
			hide: () => post('web_app_setup_back_button', { is_visible: false }),
			onClick: (handler) => listen('backButtonClicked', handler),
			offClick: (handler) => handlers.get('backButtonClicked')?.delete(handler)
		},
		HapticFeedback: {
			impactOccurred: (style) =>
				post('web_app_trigger_haptic_feedback', { type: 'impact', impact_style: style }),
			notificationOccurred: (type) =>
				post('web_app_trigger_haptic_feedback', { type: 'notification', notification_type: type }),
			selectionChanged: () => post('web_app_trigger_haptic_feedback', { type: 'selection_change' })
		},
		CloudStorage: {
			getItem: (key, callback) =>
				invoke('getStorageValues', { keys: [key] }, (error, result) =>
					error ? callback(error) : callback(null, record(result)[key] as string | undefined)
				),
			setItem: (key, value, callback) =>
				invoke('saveStorageValue', { key, value }, (error, result) =>
					error ? callback(error) : callback(null, result as boolean)
				)
		}
	};

	for (const what of ['theme', 'viewport', 'safe_area', 'content_safe_area'])
		post(`web_app_request_${what}`);

	return {
		webApp,
		close() {
			page.removeEventListener('message', onMessage);
			if (page.Telegram?.WebView?.receiveEvent === receive)
				page.Telegram = { ...page.Telegram, WebView: webView };
			if (page.TelegramGameProxy?.receiveEvent === receive) page.TelegramGameProxy = gameProxy;
			handlers.clear();
			requests.clear();
		}
	};
}
