// The host port (AD-5): what a part may know about the app that frames it, what it may ask of it,
// and what it hears from it, and nothing about how the host says it. Five parts: the context, a
// closed list of capabilities, actions that never throw, inbound tool events and change events.
// An adapter (@kneadui/host) maps one host's protocol onto this shape through createKneadHost();
// with no adapter, a page gets the plain-web default. Parts and apps read size and inset from
// here, never from the window (AD-6).
import type { ColorMode } from '../types.js';

/** How the host shows the frame. */
export type KneadDisplayMode = 'inline' | 'fullscreen' | 'pip';

/**
 * One container dimension: `exact` when the host fixes it, `max` when it only caps it, and
 * `measured` when the host gives neither, the frame's own viewport size (it follows resizes). On
 * the server, where nothing can be measured, the dimension is `undefined`.
 */
export interface KneadHostSize {
	readonly kind: 'exact' | 'max' | 'measured';
	/** CSS pixels. */
	readonly px: number;
}

/**
 * A colour role a host may set (a closed list): the page (`bg`), the surfaces cards step up
 * through, text, the hairline border, the primary action and the focus ring. Tones and danger
 * stay the theme's.
 */
export type KneadHostColor =
	| 'bg'
	| 'surface'
	| 'surface-raised'
	| 'surface-muted'
	| 'text'
	| 'text-muted'
	| 'border'
	| 'accent'
	| 'accent-hover'
	| 'on-accent'
	| 'focus';

/**
 * The colours a host gives, by role: each a plain CSS colour or `light-dark(<light>, <dark>)`
 * of two. A role left out takes the host mapping's neutral fallback.
 */
export type KneadHostColors = Readonly<Partial<Record<KneadHostColor, string>>>;

/** View state a host keeps between visits: a plain JSON-like object. */
export type KneadViewState = Readonly<Record<string, unknown>>;

/** What the port knows about the frame's host, normalised. */
export interface KneadHostContext {
	/** The host's colour theme; the system's when the host gives none. */
	readonly theme: ColorMode;
	/** The host's locale (BCP 47); the browser's when the host gives none, `en` on the server. */
	readonly locale: string;
	/** How the host shows the frame now; `inline` when the host gives none it knows. */
	readonly displayMode: KneadDisplayMode;
	/** The display modes the host offers; always lists the current one. */
	readonly displayModes: readonly KneadDisplayMode[];
	/** The container's width: as the host reports it, else measured; `undefined` on the server. */
	readonly width: KneadHostSize | undefined;
	/**
	 * The container's height: as the host reports it, else measured. `undefined` on the server, and in
	 * an inline card with no height given: its frame is as tall as its content, so there is none.
	 */
	readonly height: KneadHostSize | undefined;
	/**
	 * CSS pixels the host covers at the bottom of the frame: its safe area plus its message box, in
	 * one number, so content ends above it.
	 */
	readonly bottomInset: number;
	/**
	 * The view state the host keeps for this frame; `undefined` where the host keeps none. An adapter
	 * may hold it in memory instead: it is then readable and writable for this visit, while the
	 * `viewState` capability stays not offered.
	 */
	readonly viewState: KneadViewState | undefined;
	/**
	 * The host's colours by role, checked (a plain colour, or `light-dark()` of two); `{}` where
	 * the host gives none. A `ThemeProvider mode="host"` writes them as `--knead-host-*`.
	 */
	readonly colors: KneadHostColors;
}

/**
 * The closed list of what a host may offer. A name outside it, or one the host doesn't offer, is
 * not offered, and the part takes its fallback (AD-6).
 */
export type KneadHostCapability =
	| 'callTool'
	| 'sendMessage'
	| 'draftMessage'
	| 'openLink'
	| 'requestDisplayMode'
	| 'updateModelContext'
	| 'downloadFile'
	| 'reportSize'
	/** The host keeps view state between visits. */
	| 'viewState'
	/**
	 * Panels may float over the frame's content (popovers, menus). Never in an inline card, whose frame
	 * would cut them off.
	 */
	| 'floatingPanels'
	| 'haptics'
	/** The host has a Back button of its own that the frame can show and hear (`onBack`). */
	| 'back'
	/** The host has swipes of its own over the frame that it can hold off (`holdSwipes`). */
	| 'holdSwipes';

/**
 * An action's outcome. Actions never throw: `unsupported` when the host doesn't offer the action,
 * `failed` when the host was asked and it went wrong.
 */
export type KneadHostResult<T = undefined> =
	| { readonly ok: true; readonly value: T }
	| {
			readonly ok: false;
			readonly reason: 'unsupported' | 'failed';
			/** What went wrong, when the host said. */
			readonly message?: string;
	  };

/** The arguments a tool is being called with, sent to the frame before (or while) it runs. */
export interface KneadToolInput {
	readonly arguments: Readonly<Record<string, unknown>>;
	/** `true` while the host is still streaming the arguments. */
	readonly partial: boolean;
}

/** A tool's result, as the host hands it over. */
export interface KneadToolResult {
	readonly content?: readonly unknown[];
	readonly structuredContent?: Readonly<Record<string, unknown>>;
	readonly isError?: boolean;
	/**
	 * What the server sent the frame alone, which the model never sees. It may hold one-use tokens,
	 * so keep it out of view state, messages and model context.
	 */
	readonly _meta?: Readonly<Record<string, unknown>>;
}

/** The host cancelled the tool call that opened the frame. */
export interface KneadToolCancelled {
	readonly reason: string | undefined;
}

/** Context the frame adds for the model to read on its next turn. */
export interface KneadModelContext {
	readonly content?: readonly unknown[];
	readonly structuredContent?: Readonly<Record<string, unknown>>;
}

/** A file to download: its data (a Blob, or text) or a URL (including a `data:` URL). */
export type KneadDownload =
	| { readonly name: string; readonly data: Blob | string; readonly mimeType?: string }
	| { readonly name: string; readonly url: string };

/** A haptic feedback kind, where the host offers haptics. */
export type KneadHaptic =
	'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' | 'selection';

/** What changed in the context, or in what the host offers. */
export type KneadHostChangeKey = keyof KneadHostContext | 'capabilities';

/** The events a port sends, by name. */
export interface KneadHostEvents {
	readonly toolinput: KneadToolInput;
	readonly toolresult: KneadToolResult;
	readonly toolcancelled: KneadToolCancelled;
	/** The context keys (and `capabilities`) that changed, together, once per change. */
	readonly change: { readonly keys: readonly KneadHostChangeKey[] };
}

export interface KneadHostPort extends KneadHostContext {
	/** What the host offers, in the closed list's order. */
	readonly capabilities: readonly KneadHostCapability[];
	/** Whether the host offers it. Any string: a name outside the closed list is `false`. */
	can(capability: string): boolean;
	/** Calls one of the server's tools. */
	callTool(
		name: string,
		args?: Readonly<Record<string, unknown>>
	): Promise<KneadHostResult<KneadToolResult>>;
	/**
	 * Sends a message to the conversation, or with `draft` puts it in the message box for the user
	 * to send (`draftMessage`). A draft's `title` labels it there, where the host shows labels; it is
	 * ignored on a message that is sent.
	 */
	sendMessage(
		text: string,
		options?: { readonly draft?: boolean; readonly title?: string }
	): Promise<KneadHostResult>;
	/** Opens a link outside the frame. */
	openLink(url: string): Promise<KneadHostResult>;
	/**
	 * Asks for a display mode from those the host lists; resolves to the mode granted, the current
	 * one when refused or not offered.
	 */
	requestDisplayMode(mode: KneadDisplayMode): Promise<KneadDisplayMode>;
	/** Adds context for the model's next turn. */
	updateModelContext(context: KneadModelContext): Promise<KneadHostResult>;
	/** Downloads a file. */
	downloadFile(file: KneadDownload): Promise<KneadHostResult>;
	/** Tells the host how big the content is. A no-op where not offered. */
	reportSize(size: { readonly width?: number; readonly height: number }): void;
	/**
	 * Merges the patch over the current view state (`undefined` removes a key) and writes the
	 * whole; resolves to what was written. Writes from this port are serialized in submission
	 * order and recheck the reported state and capability before dispatch. The patch is shallow;
	 * other frames' writes are not synchronized. `unsupported` where the host keeps none, unless the
	 * adapter holds view state in memory: then it resolves `ok` and lasts for this visit only. Check
	 * `can('viewState')` before telling the user anything was kept.
	 */
	saveViewState(patch: Readonly<Record<string, unknown>>): Promise<KneadHostResult<KneadViewState>>;
	/** Haptic feedback. A no-op where not offered. */
	haptic(kind: KneadHaptic): void;
	/**
	 * Takes the host's Back button while something is open that Back should leave (a panel, edit
	 * mode); returns the release. The host shows the button while anyone holds it, and a press calls
	 * only the latest holder. A no-op where not offered, so keep another way out on the page.
	 */
	onBack(handler: () => void): () => void;
	/**
	 * Keeps the host's own vertical swipes, which close or minimize the frame, off while something on
	 * the page is dragged; returns the release. They stay off while anyone holds them, and a setting
	 * the app made itself is left as it was. A no-op where not offered. Ports made by an older core
	 * don't have it.
	 */
	holdSwipes?(): () => void;
	/**
	 * Listens for an event; returns the unsubscribe. Host tool events are one-shot, so a listener
	 * for `toolinput`, `toolresult` or `toolcancelled` added after one arrived gets the latest of
	 * that kind once, on a microtask (unless it unsubscribed by then, or a newer one reached it
	 * first). Only the latest, never a queue; `close()` drops them.
	 */
	on<E extends keyof KneadHostEvents>(
		event: E,
		listener: (detail: KneadHostEvents[E]) => void
	): () => void;
}

/**
 * What an adapter reports, as the host said it. Every field is optional and is checked: anything
 * missing or unusable falls back (system theme, browser locale, `inline`, measured size, 0 inset,
 * no colours).
 */
export interface KneadHostReport {
	readonly theme?: ColorMode;
	readonly locale?: string;
	/** `inline` means a card as tall as its content; leave it out where there is no host. */
	readonly displayMode?: KneadDisplayMode;
	readonly displayModes?: readonly KneadDisplayMode[];
	/**
	 * Only `exact` or `max`; the port measures when the host gives neither, except the height of an
	 * inline card.
	 */
	readonly width?: { readonly kind: 'exact' | 'max'; readonly px: number };
	readonly height?: { readonly kind: 'exact' | 'max'; readonly px: number };
	/** The safe area plus the message box, in CSS pixels. */
	readonly bottomInset?: number;
	/** The view state the host keeps; read only where the `viewState` capability is offered. */
	readonly viewState?: KneadViewState;
	/** The host's colours by role, as given; each value is checked and an unusable one dropped. */
	readonly colors?: Readonly<Record<string, unknown>>;
}

/**
 * One host's side of the port. `report()` and `capabilities()` are read reactively (from `$state`),
 * so the port follows them. Each action runs only when its capability is offered and is wrapped so
 * a throw or rejection becomes `failed`; an action left out is not offered.
 */
export interface KneadHostAdapter {
	report(): KneadHostReport | undefined;
	/** What the host offers; names outside the closed list are ignored. */
	capabilities(): Readonly<Partial<Record<KneadHostCapability, boolean>>>;
	callTool?(name: string, args: Readonly<Record<string, unknown>>): Promise<KneadToolResult>;
	/** `title` comes only with a draft, and never empty. */
	sendMessage?(
		text: string,
		options: { readonly draft: boolean; readonly title?: string }
	): Promise<void>;
	openLink?(url: string): Promise<void>;
	requestDisplayMode?(mode: KneadDisplayMode): Promise<KneadDisplayMode>;
	updateModelContext?(context: KneadModelContext): Promise<void>;
	downloadFile?(file: KneadDownload): Promise<void>;
	reportSize?(size: { readonly width?: number; readonly height: number }): void;
	/** Writes the whole view state (the port has already merged the patch). */
	saveViewState?(state: KneadViewState): Promise<void>;
	/**
	 * `true` while the adapter holds the view state in memory only, for hosts that keep none: the
	 * port then reads and writes it for this visit though `viewState` isn't offered.
	 */
	viewStateInMemory?(): boolean;
	haptic?(kind: KneadHaptic): void;
	/** Shows or hides the host's Back button; its presses go to the controller's `back()`. */
	backButton?(shown: boolean): void;
	/** Turns the host's vertical swipes off, or puts them back as they were. */
	holdSwipes?(held: boolean): void;
}

/** A port and the adapter's side of it: inbound events go in here. */
export interface KneadHostController {
	readonly port: KneadHostPort;
	toolInput(input: {
		readonly arguments?: Readonly<Record<string, unknown>>;
		readonly partial?: boolean;
	}): void;
	toolResult(result: KneadToolResult): void;
	toolCancelled(reason?: string): void;
	/** The host's Back button was pressed: calls the latest `onBack` handler. */
	back(): void;
	/** Drops every listener and stops change tracking. */
	close(): void;
}
