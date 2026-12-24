// The one factory every host adapter goes through (AD-5): it turns an adapter's raw report and
// actions into a KneadHostPort, so the closed capability list, the fallbacks, the size rule (exact,
// max, else measured) and the never-throwing actions are enforced once, here. Nothing here knows a
// host by name. The factory adds no listeners or effects on the server, and in the browser only
// while someone listens for changes.
import { BROWSER } from 'esm-env';
import { untrack } from 'svelte';
import { MediaQuery, createSubscriber } from 'svelte/reactivity';
import type { ColorMode } from '../types.js';
import {
	bottomInsetOf,
	changedKeys,
	colorsOf,
	displayModeOf,
	displayModesOf,
	isDisplayMode,
	isPlainObject,
	localeOf,
	messageOf,
	offeredCapabilities,
	pixelsOf,
	sizeOf,
	viewStateOf,
	mergeViewState
} from './normalise.js';
import type {
	KneadHostAdapter,
	KneadHostCapability,
	KneadHostChangeKey,
	KneadHostController,
	KneadHostEvents,
	KneadHostPort,
	KneadHostResult
} from './port.js';

// Shared across requests only as read-only system queries; no request state lives here.
const darkSystem = new MediaQuery('(prefers-color-scheme: dark)', false);

/** The system's colour theme, reactively; `light` on the server. */
export function systemTheme(): ColorMode {
	return darkSystem.current ? 'dark' : 'light';
}

/** The frame's viewport, re-read on every window resize while something tracks it. */
const viewportChanges = createSubscriber((update) => {
	window.addEventListener('resize', update);
	return () => window.removeEventListener('resize', update);
});

function measured(dimension: 'width' | 'height'): number | undefined {
	if (!BROWSER || typeof document === 'undefined') return undefined;
	viewportChanges();
	const root = document.documentElement;
	return dimension === 'width' ? root.clientWidth : root.clientHeight;
}

function browserLocale(): string {
	return BROWSER && typeof navigator !== 'undefined' && navigator.language
		? localeOf(navigator.language, 'en')
		: 'en';
}

/** Which adapter method carries out each capability; `floatingPanels` needs none. */
const methodOf: Record<KneadHostCapability, keyof KneadHostAdapter | undefined> = {
	callTool: 'callTool',
	sendMessage: 'sendMessage',
	draftMessage: 'sendMessage',
	openLink: 'openLink',
	requestDisplayMode: 'requestDisplayMode',
	updateModelContext: 'updateModelContext',
	downloadFile: 'downloadFile',
	reportSize: 'reportSize',
	viewState: 'saveViewState',
	floatingPanels: undefined,
	haptics: 'haptic',
	back: 'backButton',
	holdSwipes: 'holdSwipes'
};

const unsupported = Object.freeze({ ok: false, reason: 'unsupported' }) as KneadHostResult<never>;

/** A link the frame may open: http, https or mailto, resolved against the page. */
function linkOf(url: unknown): string | undefined {
	if (typeof url !== 'string') return undefined;
	try {
		const base = BROWSER && typeof location !== 'undefined' ? location.href : undefined;
		const parsed = new URL(url, base);
		return ['http:', 'https:', 'mailto:'].includes(parsed.protocol) ? parsed.href : undefined;
	} catch {
		return undefined;
	}
}

type Listener<E extends keyof KneadHostEvents> = (detail: KneadHostEvents[E]) => void;

/** The inbound tool events: each kind's latest is replayed to listeners added after it. */
type InboundEvent = Exclude<keyof KneadHostEvents, 'change'>;
const inboundEvents: readonly InboundEvent[] = ['toolinput', 'toolresult', 'toolcancelled'];
const isInbound = (event: keyof KneadHostEvents): event is InboundEvent =>
	(inboundEvents as readonly string[]).includes(event);

/**
 * Makes a host port from an adapter. `report()` and `capabilities()` are read on every access
 * (reactively, when they read `$state`); the adapter's actions run only when their capability is
 * offered. The controller's `toolInput`, `toolResult` and `toolCancelled` send the inbound events.
 */
export function createKneadHost(adapter: KneadHostAdapter): KneadHostController {
	const listeners: { [E in keyof KneadHostEvents]: Set<Listener<E>> } = {
		toolinput: new Set(),
		toolresult: new Set(),
		toolcancelled: new Set(),
		change: new Set()
	};
	/**
	 * The latest event of each inbound kind, replayed once to a listener added after it: host tool
	 * events are one-shot, and a part may subscribe after the host sent them. Only the latest,
	 * never a queue, so a late part sees the current tool state, not its history.
	 */
	const latest: { [E in InboundEvent]?: { readonly detail: KneadHostEvents[E] } } = {};
	let stopTracking: (() => void) | undefined;
	let closed = false;
	// The adapter writes a whole state object. Serialize this port's patches so
	// concurrent callers cannot both merge against the same stale report.
	let viewStateTail: Promise<void> = Promise.resolve();
	/** Who holds the host's Back button, latest last; only the latest hears a press. */
	const backHolders: { readonly handler: () => void }[] = [];
	let backShown = false;
	let swipeHolds = 0;

	const report = () => {
		const reported = adapter.report();
		return reported && typeof reported === 'object' ? reported : {};
	};
	/**
	 * A card in a conversation: the host itself said `inline`. Its frame is as tall as what is in it.
	 * The plain web reports no mode, so a page is never one.
	 */
	const inCard = () => report().displayMode === 'inline';
	const offered = () =>
		offeredCapabilities(adapter.capabilities(), (name) => {
			// The card's own frame would cut a floating panel off, whatever the host allows.
			if (name === 'floatingPanels' && inCard()) return false;
			const method = methodOf[name];
			return method === undefined || typeof adapter[method] === 'function';
		});
	const can = (capability: string) =>
		(offered() as readonly string[]).includes(capability as KneadHostCapability);
	/** View state works where the host keeps it, or where the adapter holds it for this visit. */
	const holdsViewState = () =>
		can('viewState') ||
		(typeof adapter.saveViewState === 'function' && adapter.viewStateInMemory?.() === true);

	function emit<E extends keyof KneadHostEvents>(event: E, detail: KneadHostEvents[E]) {
		if (closed) return;
		if (isInbound(event)) (latest as Record<string, unknown>)[event] = { detail };
		for (const listener of [...listeners[event]] as Listener<E>[]) {
			try {
				listener(detail);
			} catch (error) {
				console.error(`Knead: a host '${event}' listener threw.`, error);
			}
		}
	}

	/** Shows the host's Back button while anyone holds it, and hides it once nobody does. */
	function syncBackButton() {
		const shown = backHolders.length > 0;
		if (shown === backShown) return;
		backShown = shown;
		try {
			adapter.backButton?.(shown);
		} catch (error) {
			console.error('Knead: the host failed to change its Back button.', error);
		}
	}

	/** The first hold turns the host's swipes off and the last release puts them back. */
	function setSwipeHolds(next: number) {
		const held = next > 0;
		const changed = held !== swipeHolds > 0;
		swipeHolds = next;
		if (!changed) return;
		try {
			adapter.holdSwipes?.(held);
		} catch (error) {
			console.error('Knead: the host failed to change its swipes.', error);
		}
	}

	/** Runs an offered action; a throw or rejection becomes `failed`. */
	async function run<T>(
		capability: KneadHostCapability,
		action: () => Promise<T> | undefined,
		available: () => boolean = () => can(capability)
	): Promise<KneadHostResult<T>> {
		if (!available()) return unsupported;
		try {
			return { ok: true, value: await action() } as KneadHostResult<T>;
		} catch (error) {
			const message = messageOf(error);
			return message === undefined
				? { ok: false, reason: 'failed' }
				: { ok: false, reason: 'failed', message };
		}
	}

	const port: KneadHostPort = {
		get theme() {
			const theme = report().theme;
			return theme === 'light' || theme === 'dark' ? theme : systemTheme();
		},
		get locale() {
			return localeOf(report().locale, browserLocale());
		},
		get displayMode() {
			return displayModeOf(report().displayMode);
		},
		get displayModes() {
			return displayModesOf(report().displayModes, port.displayMode);
		},
		get width() {
			const reported = sizeOf(report().width, undefined);
			return reported ?? sizeOf(undefined, measured('width'));
		},
		get height() {
			const reported = sizeOf(report().height, undefined);
			// In a card the measure is the content's own height, which would feed back into the layout.
			return reported ?? (inCard() ? undefined : sizeOf(undefined, measured('height')));
		},
		get bottomInset() {
			return bottomInsetOf(report().bottomInset);
		},
		get viewState() {
			return holdsViewState() ? viewStateOf(report().viewState) : undefined;
		},
		get colors() {
			return colorsOf(report().colors);
		},
		get capabilities() {
			return offered();
		},
		can(capability) {
			return can(capability);
		},
		callTool(name, args = {}) {
			return run('callTool', () => adapter.callTool?.(name, isPlainObject(args) ? args : {}));
		},
		async sendMessage(text, options) {
			const draft = options?.draft === true;
			const title = draft && typeof options.title === 'string' ? options.title.trim() : '';
			const result = await run(draft ? 'draftMessage' : 'sendMessage', () =>
				adapter.sendMessage?.(String(text), title ? { draft, title } : { draft })
			);
			return result.ok ? { ok: true, value: undefined } : result;
		},
		async openLink(url) {
			if (!can('openLink')) return unsupported;
			const link = linkOf(url);
			if (link === undefined)
				return { ok: false, reason: 'failed', message: 'Only http, https and mailto links open.' };
			const result = await run('openLink', () => adapter.openLink?.(link));
			return result.ok ? { ok: true, value: undefined } : result;
		},
		async requestDisplayMode(mode) {
			const current = port.displayMode;
			if (!isDisplayMode(mode) || !can('requestDisplayMode')) return current;
			if (mode === current || !port.displayModes.includes(mode)) return current;
			const result = await run('requestDisplayMode', () => adapter.requestDisplayMode?.(mode));
			return result.ok && isDisplayMode(result.value) ? result.value : port.displayMode;
		},
		async updateModelContext(context) {
			const result = await run('updateModelContext', () =>
				adapter.updateModelContext?.(isPlainObject(context) ? context : {})
			);
			return result.ok ? { ok: true, value: undefined } : result;
		},
		async downloadFile(file) {
			const result = await run('downloadFile', () => adapter.downloadFile?.(file));
			return result.ok ? { ok: true, value: undefined } : result;
		},
		reportSize(size) {
			if (!can('reportSize')) return;
			const height = pixelsOf(size?.height);
			const width = pixelsOf(size?.width);
			if (height === undefined) return;
			try {
				adapter.reportSize?.(width === undefined ? { height } : { width, height });
			} catch (error) {
				console.error('Knead: the host failed to take the reported size.', error);
			}
		},
		async saveViewState(patch) {
			try {
				if (!holdsViewState()) return unsupported;
				// Snapshot top-level patch keys at submission. Nested values retain
				// the existing readonly JSON-like, shallow-patch contract.
				const submitted = isPlainObject(patch) ? { ...patch } : {};
				const queued = viewStateTail.then(() =>
					run(
						'viewState',
						async () => {
							// run rechecks capability at dispatch, after prior writes
							// settle. Read the adapter's current report, not a speculative
							// merge or a previous failed request.
							const state = mergeViewState(port.viewState, submitted);
							await adapter.saveViewState?.(state);
							return state;
						},
						holdsViewState
					)
				);
				// Neither a failed receipt nor an unexpected rejection blocks the
				// next request. This orders one port, not independently hosted frames.
				viewStateTail = queued.then(
					() => undefined,
					() => undefined
				);
				return await queued;
			} catch (error) {
				const message = messageOf(error);
				return message === undefined
					? { ok: false, reason: 'failed' }
					: { ok: false, reason: 'failed', message };
			}
		},
		haptic(kind) {
			if (!can('haptics')) return;
			try {
				adapter.haptic?.(kind);
			} catch (error) {
				console.error('Knead: the host failed to give haptic feedback.', error);
			}
		},
		onBack(handler) {
			if (closed || typeof handler !== 'function' || !can('back')) return () => {};
			const holder = { handler };
			backHolders.push(holder);
			syncBackButton();
			return () => {
				const index = backHolders.indexOf(holder);
				if (index === -1) return;
				backHolders.splice(index, 1);
				syncBackButton();
			};
		},
		holdSwipes() {
			if (closed || !can('holdSwipes')) return () => {};
			let held = true;
			setSwipeHolds(swipeHolds + 1);
			return () => {
				if (!held || closed) return;
				held = false;
				setSwipeHolds(swipeHolds - 1);
			};
		},
		on(event, listener) {
			// Nothing is registered on the server: a shared port (the plain-web default) would keep
			// every request's listeners. An unknown event name is a no-op too.
			if (!BROWSER || closed || typeof listener !== 'function') return () => {};
			if (!Object.hasOwn(listeners, event)) return () => {};
			const set = listeners[event] as Set<typeof listener>;
			// A listener already subscribed isn't added again, so it gets no second replay.
			const added = !set.has(listener);
			set.add(listener);
			if (event === 'change') startTracking();
			else if (added) replay(event as InboundEvent, listener as Listener<InboundEvent>);
			return () => {
				if (!set.delete(listener)) return;
				if (event === 'change' && listeners.change.size === 0) stopChangeTracking();
			};
		}
	};
	Object.freeze(port);

	/**
	 * Hands a newly added listener the latest event of its kind, once, on a microtask: unless it
	 * unsubscribed by then, the port closed, or a newer event of that kind already reached it.
	 */
	function replay<E extends InboundEvent>(event: E, listener: Listener<E>) {
		const held = latest[event];
		if (!held) return;
		queueMicrotask(() => {
			if (closed || latest[event] !== held || !listeners[event].has(listener)) return;
			try {
				listener(held.detail);
			} catch (error) {
				console.error(`Knead: a host '${event}' listener threw.`, error);
			}
		});
	}

	/** The context and offers as one comparable snapshot, in the order change events name keys. */
	const snapshot = (): Record<KneadHostChangeKey, unknown> => ({
		theme: port.theme,
		locale: port.locale,
		displayMode: port.displayMode,
		displayModes: port.displayModes,
		width: port.width,
		height: port.height,
		bottomInset: port.bottomInset,
		viewState: port.viewState,
		colors: port.colors,
		capabilities: port.capabilities
	});

	function startTracking() {
		if (stopTracking || !BROWSER) return;
		// The baseline is taken now, so a change made before the effect first runs is still seen.
		let previous = untrack(snapshot);
		stopTracking = $effect.root(() => {
			$effect(() => {
				const next = snapshot();
				untrack(() => {
					const keys = changedKeys(previous, next);
					previous = next;
					if (keys.length > 0) emit('change', { keys });
				});
			});
		});
	}

	function stopChangeTracking() {
		stopTracking?.();
		stopTracking = undefined;
	}

	return {
		port,
		toolInput(input) {
			emit('toolinput', {
				arguments: isPlainObject(input?.arguments) ? input.arguments : {},
				partial: input?.partial === true
			});
		},
		toolResult(result) {
			emit('toolresult', isPlainObject(result) ? result : {});
		},
		toolCancelled(reason) {
			emit('toolcancelled', { reason: typeof reason === 'string' ? reason : undefined });
		},
		back() {
			try {
				backHolders.at(-1)?.handler();
			} catch (error) {
				console.error('Knead: an onBack handler threw.', error);
			}
		},
		close() {
			stopChangeTracking();
			backHolders.length = 0;
			syncBackButton();
			setSwipeHolds(0);
			closed = true;
			for (const set of Object.values(listeners)) set.clear();
			for (const event of inboundEvents) delete latest[event];
		}
	};
}
