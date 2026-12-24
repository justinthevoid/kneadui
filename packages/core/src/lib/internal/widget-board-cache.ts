// A copy of the board's layouts kept near the reader, so home opens as they left it before the app's
// own copy arrives. It lives in the host's view state, or in the browser's storage on the plain web,
// under `knead.home`. The app's saved copy stays the one that counts.
import { plainWebHost } from '../host/context.svelte.js';
import { isPlainObject } from '../host/normalise.js';
import type { KneadHostPort, KneadHostResult } from '../host/port.js';
import type { WidgetBoardLayouts } from './widget-board-host.js';
import type { WidgetBoardLayout } from './widget-board-layout.js';

type Form = WidgetBoardLayout['formFactor'];
/** What `save` reads of an `onlayout` intent. */
type SavedIntent = { readonly kind: string; readonly layout: WidgetBoardLayout };

export interface WidgetBoardCache {
	/**
	 * The cached layout of each form factor, exactly as stored, for the board's `layouts`: the board
	 * shows the default for one it can't read. Reactive under a host's port; the browser's storage
	 * is not.
	 */
	read(): Partial<WidgetBoardLayouts<unknown>>;
	/** When the cached layout was edited: an ISO 8601 time in UTC, to compare with the app's copy. */
	editedAt(form: Form): string | undefined;
	/**
	 * When the reader reset this form factor, if that was their last edit of it: an ISO 8601 time in
	 * UTC. There is then no cached layout, and no `editedAt`.
	 */
	resetAt(form: Form): string | undefined;
	/**
	 * Caches the layout an `onlayout` intent carries, or for a reset the time in place of the layout.
	 * Everything else stored under the key is kept as it is, unreadable or newer layouts included.
	 */
	save(intent: SavedIntent): Promise<KneadHostResult>;
}

const key = 'knead.home';

/** Create one for each board, and call `save` from its `onlayout`. Nothing else ever writes. */
export function createWidgetBoardCache(host: KneadHostPort): WidgetBoardCache {
	const browser = host === plainWebHost;
	let tail: Promise<unknown> = Promise.resolve();

	function stored(): unknown {
		if (!browser) return host.viewState?.[key];
		try {
			return JSON.parse(globalThis.localStorage?.getItem(key) ?? 'null');
		} catch {
			// The server, a browser that blocks storage, or text that isn't JSON.
			return undefined;
		}
	}
	function home(): Record<string, unknown> {
		const value = stored();
		return isPlainObject(value) ? value : {};
	}
	function entry(form: Form): Record<string, unknown> {
		const value = home()[form];
		return isPlainObject(value) ? value : {};
	}

	async function write({ kind, layout }: SavedIntent, editedAt: string): Promise<KneadHostResult> {
		try {
			const next = {
				...home(),
				[layout.formFactor]: kind === 'reset' ? { resetAt: editedAt } : { layout, editedAt }
			};
			if (!browser) {
				const answer = await host.saveViewState({ [key]: next });
				return answer.ok ? { ok: true, value: undefined } : answer;
			}
			const storage = globalThis.localStorage;
			if (!storage) return { ok: false, reason: 'unsupported' };
			storage.setItem(key, JSON.stringify(next));
			return { ok: true, value: undefined };
		} catch (error) {
			return {
				ok: false,
				reason: 'failed',
				message: error instanceof Error ? error.message : String(error)
			};
		}
	}

	const timeOf = (form: Form, name: 'editedAt' | 'resetAt') => {
		const time = entry(form)[name];
		return typeof time === 'string' ? time : undefined;
	};

	return {
		read() {
			const layouts: { wide?: unknown; narrow?: unknown } = {};
			for (const form of ['wide', 'narrow'] as const) {
				const { layout } = entry(form);
				if (layout !== undefined) layouts[form] = layout;
			}
			return layouts;
		},
		editedAt: (form) => timeOf(form, 'editedAt'),
		resetAt: (form) => timeOf(form, 'resetAt'),
		save(intent) {
			const editedAt = new Date().toISOString();
			// The host merges only the top level of its view state, so each write rebuilds the whole
			// value from what is stored then. One at a time, or two quick edits would lose one.
			const saved = tail.then(() => write(intent, editedAt));
			tail = saved;
			return saved;
		}
	};
}
