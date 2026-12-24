/** A timer is a presentation deadline, never an operation result. Each instance is local to one stack. */
export interface ToastClock {
	now(): number;
	set(callback: () => void, delay: number): unknown;
	clear(handle: unknown): void;
}

interface Lifetime {
	/** `notice` reports no operation, so it has no outcome. */
	status: 'notice' | 'pending' | 'confirmed' | 'failed';
	duration: number | null;
	elapsed: number;
	started: number | null;
	handle: unknown;
	hover: boolean;
	focus: boolean;
	requested: boolean;
}

export interface ToastLifetimeRecord {
	id: string;
	status: Lifetime['status'];
	durationMs?: number | null;
}

const browserClock: ToastClock = {
	now: () => performance.now(),
	set: (callback, delay) => setTimeout(callback, delay),
	clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)
};

/** Pending is sticky, failed sticky by default, confirmed and a notice default to five seconds. */
export function toastDuration(status: Lifetime['status'], duration?: number | null): number | null {
	if (status === 'pending') return null;
	if (duration === undefined) return status === 'failed' ? null : 5000;
	return typeof duration === 'number' && Number.isFinite(duration) && duration > 0
		? duration
		: null;
}

export class ToastLifetimes {
	readonly #items = new Map<string, Lifetime>();
	#clock: ToastClock;
	#expire: (id: string) => void;

	constructor(expire: (id: string) => void, clock: ToastClock = browserClock) {
		this.#expire = expire;
		this.#clock = clock;
	}

	#stop(item: Lifetime) {
		if (item.started === null) return;
		item.elapsed += Math.max(0, this.#clock.now() - item.started);
		item.started = null;
		this.#clock.clear(item.handle);
	}

	#start(id: string, item: Lifetime) {
		if (
			item.duration === null ||
			item.requested ||
			item.hover ||
			item.focus ||
			item.started !== null
		)
			return;
		item.started = this.#clock.now();
		// Chunk very long waits rather than overflow browser's signed 32-bit timer range.
		item.handle = this.#clock.set(
			() => {
				this.#stop(item);
				if (item.duration !== null && item.elapsed < item.duration) this.#start(id, item);
				else if (this.request(id)) this.#expire(id);
			},
			Math.max(0, Math.min(item.duration - item.elapsed, 2147483647))
		);
	}

	/** A status transition is a new presentation generation. Repeated snapshots, reorder and text
	 * changes are not. Changing a duration adjusts the original budget, not its elapsed portion. */
	sync(records: readonly ToastLifetimeRecord[]) {
		const ids = new Set(records.map((record) => record.id));
		for (const [id, item] of this.#items) {
			if (!ids.has(id)) {
				this.#stop(item);
				this.#items.delete(id);
			}
		}
		for (const record of records) {
			const duration = toastDuration(record.status, record.durationMs);
			let item = this.#items.get(record.id);
			if (!item || item.status !== record.status) {
				if (item) this.#stop(item);
				item = {
					status: record.status,
					duration,
					elapsed: 0,
					started: null,
					handle: undefined,
					requested: false,
					hover: item?.hover ?? false,
					focus: item?.focus ?? false
				};
				this.#items.set(record.id, item);
			} else if (duration !== item.duration) {
				this.#stop(item);
				item.duration = duration;
			}
			this.#start(record.id, item);
		}
	}

	pause(id: string, kind: 'hover' | 'focus', paused: boolean) {
		const item = this.#items.get(id);
		if (!item) return;
		item[kind] = paused;
		if (item.hover || item.focus) this.#stop(item);
		else this.#start(id, item);
	}

	/** At most one dismissal intent per generation, even if the owner retains the record. */
	request(id: string): boolean {
		const item = this.#items.get(id);
		if (!item || item.requested) return false;
		item.requested = true;
		this.#stop(item);
		return true;
	}

	dispose() {
		for (const item of this.#items.values()) this.#stop(item);
		this.#items.clear();
	}
}
