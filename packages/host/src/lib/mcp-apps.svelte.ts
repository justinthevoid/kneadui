// The MCP Apps adapter (AD-5, AD-13): one ext-apps `App` per frame, connected to the host over
// postMessage. The host context is mapped onto Knead's host port and kept current as the host
// changes it; the offers come from what the host reports at initialize (its capabilities, its
// context, ChatGPT's `window.openai`); every action goes through the one `App`; the host's tool
// events reach the port. ChatGPT's additions (drafts, widget state, the opening tool and its deep
// link) are written here too. This package is the only frame code that imports ext-apps.
import { App, PostMessageTransport, type McpUiHostContext } from '@modelcontextprotocol/ext-apps';
import type { McpUiHostCapabilities } from '@modelcontextprotocol/ext-apps';
import {
	createKneadHost,
	type KneadDisplayMode,
	type KneadHostPort,
	type KneadViewState
} from '@kneadui/core/host';
import { downloadContentsOf } from './download.js';
import {
	bottomInsetOf,
	capabilitiesOf,
	colorsOf,
	deepLinkOf,
	displayModeOf,
	displayModesOf,
	localeOf,
	mergeContext,
	messageParamsOf,
	sizeOf,
	themeOf,
	toolNameOf,
	toolResultOf
} from './map.js';
import {
	canSaveWidgetState,
	onGlobalsChange,
	onWidgetStateChange,
	readWidgetState,
	writeWidgetState
} from './openai.js';

export interface McpAppsHostOptions {
	/** Who the frame is, as the host sees it. */
	readonly appInfo: { readonly name: string; readonly version: string };
	/** The display modes this frame supports, offered to the host. All three by default. */
	readonly displayModes?: readonly KneadDisplayMode[];
	/** The window the host speaks from; `window.parent` by default. */
	readonly parent?: Window;
}

export interface McpAppsConnection {
	/** The host port, live: it follows every context change the host sends. */
	readonly port: KneadHostPort;
	/** The host context as the host reported it, merged over its changes; `undefined` before. */
	readonly reported: Readonly<McpUiHostContext> | undefined;
	/** The host's name and version, once connected. */
	readonly hostInfo: { readonly name: string; readonly version: string } | undefined;
	/** The tool whose call opened the frame (`toolInfo.tool.name`), when the host says; live. */
	readonly toolName: string | undefined;
	/** ChatGPT's deep link for the frame (`openai/deepLink`), a path starting with `/`; live. */
	readonly deepLink: string | undefined;
	/** `true` once connected; `false` when there is no host or it didn't answer. Never rejects. */
	readonly ready: Promise<boolean>;
	/** Closes the connection; a later `connectMcpAppsHost()` makes a new one. */
	close(): Promise<void>;
}

/** The frame's one connection (AD-13): a second call returns it rather than a second `App`. */
let current: McpAppsConnection | undefined;
let warned = false;

function warnOnce(message: string, error?: unknown) {
	if (warned) return;
	warned = true;
	console.warn(`Knead: ${message} The page uses the plain-web host defaults.`, error ?? '');
}

/** A host's `isError` answer, as the failure the port reports. */
function refused(result: { isError?: boolean } | undefined, what: string) {
	if (result?.isError === true) throw new Error(`The host refused ${what}.`);
}

/**
 * Connects this frame to its MCP Apps host. With no host around the page (no parent window) or a
 * host that doesn't answer, the port keeps the plain-web context (the system theme, the browser's
 * locale, inline, the measured size, no inset) and offers nothing, so every action resolves
 * `unsupported`. The failure is logged once and nothing throws.
 */
export function connectMcpAppsHost(options: McpAppsHostOptions): McpAppsConnection {
	if (current) return current;

	const frameModes: readonly KneadDisplayMode[] = [
		...(options.displayModes ?? ['inline', 'fullscreen', 'pip'])
	];

	let reported = $state.raw<McpUiHostContext | undefined>(undefined);
	let hostInfo = $state.raw<{ name: string; version: string } | undefined>(undefined);
	let hostCapabilities = $state.raw<McpUiHostCapabilities | undefined>(undefined);
	let connected = $state(false);
	let widgetState = $state.raw<unknown>(readWidgetState());
	// Whether ChatGPT keeps widget state here: `window.openai` is a plain property, so its answer
	// is held here and refreshed at creation, once connected and on every `openai:set_globals`.
	let canSave = $state(canSaveWidgetState());
	// A display mode the host granted, shown at once, until the host's own context next carries a
	// `displayMode`; `reported` stays exactly what the host sent.
	let granted = $state<KneadDisplayMode | undefined>(undefined);
	const context = () =>
		granted === undefined ? reported : mergeContext(reported, { displayMode: granted });

	const app = new App(
		{ name: options.appInfo.name, version: options.appInfo.version },
		{ availableDisplayModes: [...frameModes] },
		// The frame fills what the host gives it; parts report a size through the port.
		{ autoResize: false }
	);

	// Every adapter goes through core's factory, which normalises the context (measuring the size
	// the host leaves out), closes the capability list and runs an action only when it is offered.
	const host = createKneadHost({
		report: () => ({
			theme: themeOf(reported),
			locale: localeOf(reported),
			// Before a host answers, or without one, this is a page and not a card in a conversation.
			displayMode: connected ? displayModeOf(context()) : undefined,
			displayModes: displayModesOf(context()),
			width: sizeOf(reported, 'width'),
			height: sizeOf(reported, 'height'),
			// The effective mode (a granted one too) decides ChatGPT's composer clearance.
			bottomInset: bottomInsetOf(context(), hostInfo?.name),
			viewState: widgetState as KneadViewState | undefined,
			colors: colorsOf(reported)
		}),
		capabilities: () =>
			capabilitiesOf({
				connected,
				hostCapabilities,
				context: context(),
				hostName: hostInfo?.name,
				frameModes,
				widgetState: canSave
			}),
		async callTool(name, args) {
			return toolResultOf(await app.callServerTool({ name, arguments: { ...args } }));
		},
		async sendMessage(text, { draft, title }) {
			refused(await app.sendMessage(messageParamsOf(text, draft, title)), 'the message');
		},
		async openLink(url) {
			refused(await app.openLink({ url }), 'to open the link');
		},
		async requestDisplayMode(mode) {
			// A mode this frame didn't declare isn't asked for: the current one stands.
			if (!frameModes.includes(mode)) return displayModeOf(context());
			const answer = (await app.requestDisplayMode({ mode })).mode;
			// The host's context change may come later; the port shows the granted mode at once.
			if (displayModeOf({ displayMode: answer }) !== answer) return displayModeOf(context());
			granted = answer;
			return answer;
		},
		async updateModelContext(context) {
			await app.updateModelContext(context as Parameters<App['updateModelContext']>[0]);
		},
		async downloadFile(file) {
			const contents = await downloadContentsOf(file);
			refused(await app.downloadFile({ contents }), 'the download');
		},
		reportSize(size) {
			app.sendSizeChanged(size).catch((error: unknown) => {
				console.error('Knead: the host failed to take the reported size.', error);
			});
		},
		async saveViewState(state) {
			await writeWidgetState(state);
			widgetState = state;
		}
	});
	const port = host.port;

	// Listeners go on before connect: the host may send its context change and its one-shot tool
	// events while connecting, and core replays the latest tool event to parts that listen later.
	app.addEventListener('hostcontextchanged', (update) => {
		reported = mergeContext(reported, update);
		if (update && Object.hasOwn(update, 'displayMode')) granted = undefined;
	});
	app.addEventListener('toolinputpartial', (params) => {
		host.toolInput({ arguments: params?.arguments, partial: true });
	});
	app.addEventListener('toolinput', (params) => {
		host.toolInput({ arguments: params?.arguments, partial: false });
	});
	app.addEventListener('toolresult', (result) => {
		host.toolResult(toolResultOf(result));
	});
	app.addEventListener('toolcancelled', (params) => {
		host.toolCancelled(params?.reason);
	});
	// Nothing is held open, so the frame is always ready to go when the host closes it.
	app.onteardown = async () => ({});
	// ChatGPT's widget state follows its globals as well as our own writes.
	const stopWidgetState = onWidgetStateChange((state) => {
		widgetState = state;
	});
	const stopGlobals = onGlobalsChange(() => {
		canSave = canSaveWidgetState();
	});

	const parent = options.parent ?? (typeof window === 'undefined' ? undefined : window.parent);
	let ready: Promise<boolean>;
	if (!parent || parent === globalThis.window) {
		warnOnce('no MCP Apps host is around this page.');
		ready = Promise.resolve(false);
	} else {
		ready = app.connect(new PostMessageTransport(parent, parent)).then(
			() => {
				reported = mergeContext(reported, app.getHostContext());
				const info = app.getHostVersion();
				hostInfo = info ? { name: info.name, version: info.version } : undefined;
				hostCapabilities = app.getHostCapabilities();
				widgetState = readWidgetState();
				canSave = canSaveWidgetState();
				connected = true;
				return true;
			},
			(error: unknown) => {
				warnOnce("the MCP Apps host didn't answer.", error);
				return false;
			}
		);
	}

	const connection: McpAppsConnection = {
		port,
		get reported() {
			return reported;
		},
		get hostInfo() {
			return hostInfo;
		},
		get toolName() {
			return toolNameOf(reported);
		},
		get deepLink() {
			return deepLinkOf(reported);
		},
		ready,
		async close() {
			if (current === connection) current = undefined;
			stopWidgetState();
			stopGlobals();
			connected = false;
			host.close();
			await app.close();
		}
	};
	current = connection;
	return connection;
}
