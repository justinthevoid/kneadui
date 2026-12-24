export type KneadHost = 'standalone' | 'chatgpt';
export type KneadBrand = 'linen' | 'iris';
export type ColorMode = 'light' | 'dark';
export type ThemeMode = ColorMode | 'system' | 'host';
export type KneadDensity = 'compact' | 'comfortable' | 'touch';
export type MotionCharacter = 'precise' | 'tactile' | 'expressive';
export type MotionPreference = 'system' | 'reduced' | 'none';
export type ResolvedMotion = 'full' | 'reduced' | 'none';
/** Status tones with `--knead-tone-<tone>-{edge,surface,text}` tokens. */
export type KneadTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'stale';
/** Where a Card's tone tint goes: its header (default), the whole card, or nowhere. */
export type KneadCardTint = 'header' | 'card' | 'none';
/** How a TrendCard lays out: one slim line across, or a block with the sparkline at the bottom. */
export type KneadTrendLayout = 'row' | 'tile';
/**
 * Elevation layers, each with a `--knead-surface-<layer>` surface, a `--knead-elevation-<layer>`
 * shadow (rim and drop shadow) and a `--knead-grain-<layer>` grain. `flat` is the old name of
 * `resting`, kept until 1.0.
 */
export type KneadElevation = 'resting' | 'flat' | 'raised' | 'floating';
/** Starter project hues; consumers may add their own `--knead-hue-<name>`. */
export type KneadStarterHue = 'clay' | 'rose' | 'teal' | 'violet' | 'moss';
export type KneadHue = KneadStarterHue | (string & {});
/** One colour for both modes, or a colour per mode. Only plain colour values are applied. */
export type KneadHueValue = string | { light: string; dark: string };
/** Hue name → colour, applied as `--knead-hue-<name>` by a ThemeProvider and its nested providers. */
export type KneadHues = Partial<Record<KneadHue, KneadHueValue>>;

export interface KneadThemeContext {
	readonly host: KneadHost;
	readonly brand: KneadBrand;
	readonly mode: ThemeMode;
	readonly hostColorMode: ColorMode | undefined;
	readonly resolvedMode: ColorMode;
	readonly density: KneadDensity;
	readonly character: MotionCharacter;
	readonly motion: MotionPreference;
	readonly resolvedMotion: ResolvedMotion;
	/** Project hues supplied by this provider and its ancestors. */
	readonly hues: Readonly<KneadHues>;
}

export interface QueueEntry {
	/** Queue occurrence identity. Two entries may refer to the same track. */
	id: string;
	trackId: string;
	title: string;
	artist: string;
	album?: string;
	durationSeconds: number;
	artwork?: { from: string; to: string; accent?: string };
}

export interface QueueContext {
	/** Opaque source identity. Replace it when the adapter resets its source context. */
	sourceEpoch: string;
	/** Authoritative order/membership revision. Consumers compare equality, not ordering. */
	revision: string;
	canMove: boolean;
}

export type QueueMoveDestination =
	| { type: 'before'; entryId: string }
	| { type: 'after'; entryId: string }
	| { type: 'start' }
	| { type: 'end' };

export interface QueueMoveIntent {
	type: 'move';
	/** Queue occurrence to move, not its recording identity. */
	entryId: string;
	destination: QueueMoveDestination;
	sourceEpoch: string;
	queueRevision: string;
}

/**
 * An applied outcome published atomically with its authoritative entries and queueContext.
 * Keep the same receipt id when republishing that outcome; a receipt delivered before its
 * matching snapshot is ineligible and will not be replayed when a later snapshot matches.
 */
export interface QueueMoveReceipt {
	/** Stable outcome identity. Repeated snapshots must not replay this receipt. */
	id: string;
	/** Correlates with PlayerPending.id. */
	requestId: string;
	entryId: string;
	sourceEpoch: string;
	resultingRevision: string;
}

export type PlayerIntent =
	| { type: 'play' | 'pause' | 'previous' | 'next' }
	| { type: 'select'; entryId: string }
	| { type: 'seek'; entryId: string; positionSeconds: number }
	| QueueMoveIntent
	| { type: 'retry'; errorId: string };

export interface PlayerPending {
	id: string;
	intent: PlayerIntent;
	label?: string;
}

export interface PlayerError {
	id: string;
	message: string;
	retryable?: boolean;
	retryLabel?: string;
	outcome?: 'failed' | 'uncertain';
}

export interface PlayerQueueState {
	entries: readonly QueueEntry[];
	/** Omission preserves a read/select-only queue without movement controls. */
	queueContext?: QueueContext;
	/**
	 * Publish with the applied entries and matching queueContext in one state update.
	 * Eligible only when its epoch/revision matches that context and the entry exists.
	 */
	queueCommit?: QueueMoveReceipt | null;
	currentEntryId: string | null;
	selectedEntryId?: string | null;
	playback: 'playing' | 'paused';
	positionSeconds: number;
	pending: PlayerPending | null;
	error: PlayerError | null;
}

export interface SeekPreview {
	entryId: string;
	positionSeconds: number;
}

/** Adapter-owned operation snapshot. A proposal is not an observation or a receipt. */
export type Outcome<T = void> =
	| {
			readonly status: 'pending';
			readonly previous?: T;
			readonly proposed?: T;
			readonly message?: string;
	  }
	| ({ readonly status: 'confirmed'; readonly message?: string } & ([T] extends [void]
			? { readonly value?: T }
			: { readonly value: T }))
	| { readonly status: 'failed'; readonly previous?: T; readonly reason: string };
