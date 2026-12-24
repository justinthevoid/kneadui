export type WidgetBoardPreferredSize = 'S' | 'M' | 'L';

export interface WidgetBoardLayout {
	readonly version: 1;
	readonly formFactor: 'wide' | 'narrow';
	readonly order: readonly string[];
	readonly preferredSizes: Readonly<Record<string, WidgetBoardPreferredSize>>;
	readonly hidden: readonly string[];
}

export function isWidgetBoardId(value: unknown): value is string {
	return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

export function isWidgetBoardPreferredSize(value: unknown): value is WidgetBoardPreferredSize {
	return value === 'S' || value === 'M' || value === 'L';
}

function isRecord(value: unknown): value is object {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const prototype: unknown = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

function ownValue(object: object, key: string): unknown {
	return Object.getOwnPropertyDescriptor(object, key)?.value;
}

function readIds(value: unknown): string[] | undefined {
	if (!Array.isArray(value)) return;
	const length = ownValue(value, 'length');
	if (typeof length !== 'number' || Reflect.ownKeys(value).length !== length + 1) return;
	const ids = new Set<string>();
	for (let index = 0; index < length; index++) {
		const id = ownValue(value, String(index));
		if (!isWidgetBoardId(id) || ids.has(id)) return;
		ids.add(id);
	}
	return [...ids];
}

function readLayout(value: unknown): WidgetBoardLayout | undefined {
	try {
		if (!isRecord(value) || Reflect.ownKeys(value).length !== 5) return;
		if (ownValue(value, 'version') !== 1) return;
		const formFactor = ownValue(value, 'formFactor');
		if (formFactor !== 'wide' && formFactor !== 'narrow') return;
		const order = readIds(ownValue(value, 'order'));
		const hidden = readIds(ownValue(value, 'hidden'));
		const preferences = ownValue(value, 'preferredSizes');
		if (!order || !hidden || !isRecord(preferences)) return;

		const ids = new Set(order);
		if (hidden.some((id) => !ids.has(id))) return;
		if (Reflect.ownKeys(preferences).length !== ids.size) return;
		const preferredSizes = new Map<string, WidgetBoardPreferredSize>();
		for (const id of order) {
			const size = ownValue(preferences, id);
			if (!isWidgetBoardPreferredSize(size)) return;
			preferredSizes.set(id, size);
		}
		return {
			version: 1,
			formFactor,
			order,
			preferredSizes: Object.fromEntries(preferredSizes),
			hidden
		};
	} catch {
		// An unreadable object (for example, a revoked proxy) is an invalid snapshot.
		return undefined;
	}
}

/** Read a decoded snapshot against the current form factor and inventory. */
export function reconcileWidgetBoardLayout(
	saved: unknown,
	defaults: WidgetBoardLayout
): { source: 'saved' | 'default'; layout: WidgetBoardLayout } {
	const fallback = readLayout(defaults);
	if (!fallback) throw new TypeError('Invalid widget board defaults');
	const layout = readLayout(saved);
	if (!layout || layout.formFactor !== fallback.formFactor) {
		return { source: 'default', layout: fallback };
	}

	const retained = layout.order.filter((id) => Object.hasOwn(fallback.preferredSizes, id));
	const added = fallback.order.filter((id) => !Object.hasOwn(layout.preferredSizes, id));
	const order = retained.concat(added);
	const savedHidden = new Set(layout.hidden);
	const defaultHidden = new Set(fallback.hidden);
	return {
		source: 'saved',
		layout: {
			version: fallback.version,
			formFactor: fallback.formFactor,
			order,
			preferredSizes: Object.fromEntries([
				...retained.map((id) => [id, layout.preferredSizes[id]] as const),
				...added.map((id) => [id, fallback.preferredSizes[id]] as const)
			]),
			hidden: retained
				.filter((id) => savedHidden.has(id))
				.concat(added.filter((id) => defaultHidden.has(id)))
		}
	};
}
