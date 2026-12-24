// The stub host: a stand-in for an MCP Apps host that frames a built page in a sandboxed iframe
// and plays the host's side with ext-apps' AppBridge, so the frame runs as it would in a real
// host, adapter and all. The query sets what it is and the context it starts with:
//   ?host=bare|chatgpt|claude|codex (default bare: "Knead stub host", no capabilities)
//   ?mode=inline|fullscreen (the starting display mode; each profile has its own default)
//   ?modes=inline,fullscreen,pip (the modes the host lists; each profile has its own default)
//   ?frame=widget|probe|part (default widget: the showcase; probe: the adapter's test frame; part:
//     the part card, whose iframe takes each height it reports, capped by maxHeight, as an inline
//     host sizes a frame)
//   ?tool=show_part (the tool the host says opened the frame is knead.showcase.show_part)
//   ?result=init (send a tool result right after the frame has initialized)
//   ?theme=dark|light  ?width=&height= (exact)  ?maxWidth=&maxHeight= (caps)  ?inset=<bottom px>
//   ?styles=none (send no style variables, even where the profile has them)
// With no size given the host reports no containerDimensions. The chatgpt and claude profiles send
// colour style variables (`styles.variables`) for the theme, and `update({ theme })` sends the new
// theme's with it, as ChatGPT does; codex and bare send none. `window.harness` records every
// request the frame makes, lets a test set what one answers, changes the context live and sends
// the tool events.
import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
import type {
	McpUiHostCapabilities,
	McpUiHostContext,
	McpUiStyles,
	McpUiStyleVariableKey
} from '@modelcontextprotocol/ext-apps';

const params = new URLSearchParams(location.search);
const number = (name: string) => {
	const value = params.get(name);
	return value === null ? undefined : Number(value);
};

type DisplayMode = 'inline' | 'fullscreen' | 'pip';

interface HostProfile {
	readonly name: string;
	/** The host's version at initialize; 1.0.0 when the profile gives none. */
	readonly version?: string;
	readonly displayMode: DisplayMode;
	readonly availableDisplayModes: readonly DisplayMode[];
	readonly capabilities: McpUiHostCapabilities;
	/** Context fields beyond the shared ones. */
	readonly context?: McpUiHostContext;
	/** The colour style variables the host sends for each theme; none when left out. */
	readonly styles?: Readonly<Record<'light' | 'dark', StyleVariables>>;
}

type StyleVariables = Partial<Record<McpUiStyleVariableKey, string>>;

// Stand-in values for ChatGPT: plain hex, a set per theme, close to ChatGPT's own greys. ChatGPT's
// real values are unrecorded until read from the showcase's raw readout.
const chatgptLight: StyleVariables = {
	'--color-background-primary': '#ffffff',
	'--color-background-secondary': '#f3f3f3',
	'--color-text-primary': '#0d0d0d',
	'--color-text-secondary': '#5d5d5d',
	'--color-border-primary': '#e5e5e5',
	'--color-background-inverse': '#0d0d0d',
	'--color-text-inverse': '#ffffff',
	'--color-ring-primary': '#0285ff'
};
const chatgptDark: StyleVariables = {
	'--color-background-primary': '#212121',
	'--color-background-secondary': '#303030',
	'--color-text-primary': '#ffffff',
	'--color-text-secondary': '#afafaf',
	'--color-border-primary': '#424242',
	'--color-background-inverse': '#ffffff',
	'--color-text-inverse': '#0d0d0d',
	'--color-ring-primary': '#0285ff'
};
// Stand-in values for Claude: one set for both themes, in `light-dark()`.
const claudeBoth: StyleVariables = {
	'--color-background-primary': 'light-dark(#faf9f5, #262624)',
	'--color-text-primary': 'light-dark(#141413, #faf9f5)',
	'--color-background-inverse': 'light-dark(#141413, #faf9f5)',
	'--color-text-inverse': 'light-dark(#faf9f5, #141413)'
};

const openedBy = {
	toolInfo: {
		tool: {
			name: params.get('tool') === 'show_part' ? 'knead.showcase.show_part' : 'knead.showcase.open',
			inputSchema: { type: 'object' as const }
		}
	}
};

const profiles: Record<string, HostProfile> = {
	// Today's stub host: what the showcase's own tests have always run against.
	bare: {
		name: 'Knead stub host',
		displayMode: 'fullscreen',
		availableDisplayModes: ['inline', 'fullscreen'],
		capabilities: {}
	},
	// ChatGPT desktop's sidebar at 2560x1440, as measured on 2026-11-15: fullscreen only, a capped
	// size, and a bottom inset of 0 though its message box floats over the frame.
	chatgpt: {
		name: 'chatgpt',
		version: '26.1111.21308',
		displayMode: 'fullscreen',
		availableDisplayModes: ['fullscreen'],
		capabilities: {
			serverTools: {},
			message: {},
			experimental: { 'openai/message': {} },
			openLinks: {},
			updateModelContext: {}
		},
		context: {
			...openedBy,
			'openai/deepLink': { url: '/showcase/open' },
			containerDimensions: { maxWidth: 1992, maxHeight: 996 },
			safeAreaInsets: { top: 0, right: 0, bottom: 0, left: 0 }
		},
		styles: { light: chatgptLight, dark: chatgptDark }
	},
	claude: {
		name: 'Claude stub',
		displayMode: 'inline',
		availableDisplayModes: ['inline', 'fullscreen'],
		capabilities: { serverTools: {}, message: {}, openLinks: {}, downloadFile: {} },
		context: openedBy,
		styles: { light: claudeBoth, dark: claudeBoth }
	},
	codex: {
		name: 'Codex stub',
		displayMode: 'inline',
		availableDisplayModes: ['inline', 'fullscreen'],
		capabilities: { serverTools: {}, message: {}, openLinks: {} },
		context: openedBy
	}
};

const profile = profiles[params.get('host') ?? 'bare'] ?? profiles.bare;
const startMode = params.get('mode');
const frameNames = ['widget', 'probe', 'part', 'diagnostic'] as const;
const frameName = frameNames.find((name) => name === params.get('frame')) ?? 'widget';
/** The part card's height, as it last reported it; it sizes the iframe as an inline host does. */
let reportedHeight: number | undefined;

const width = number('width');
const height = number('height');
const maxWidth = number('maxWidth');
const maxHeight = number('maxHeight');
const inset = number('inset');
const sendsStyles = params.get('styles') !== 'none';

/** The style variables the host sends for a theme, or none. */
function stylesFor(theme: 'light' | 'dark'): McpUiHostContext['styles'] | undefined {
	const variables = sendsStyles ? profile.styles?.[theme] : undefined;
	return variables ? { variables: { ...variables } as McpUiStyles } : undefined;
}

const dimensions: Record<string, number> = {};
if (width !== undefined) dimensions.width = width;
else if (maxWidth !== undefined) dimensions.maxWidth = maxWidth;
if (height !== undefined) dimensions.height = height;
else if (maxHeight !== undefined) dimensions.maxHeight = maxHeight;

const startTheme = params.get('theme') === 'dark' ? 'dark' : 'light';
const startStyles = stylesFor(startTheme);

let context: McpUiHostContext = {
	theme: startTheme,
	displayMode:
		startMode === 'inline' || startMode === 'fullscreen' || startMode === 'pip'
			? startMode
			: profile.displayMode,
	availableDisplayModes: params.has('modes')
		? (params.get('modes')!.split(',') as DisplayMode[])
		: [...profile.availableDisplayModes],
	platform: 'desktop',
	...profile.context,
	...(Object.keys(dimensions).length > 0
		? { containerDimensions: dimensions as McpUiHostContext['containerDimensions'] }
		: {}),
	...(inset !== undefined ? { safeAreaInsets: { top: 0, right: 0, bottom: inset, left: 0 } } : {}),
	...(startStyles ? { styles: startStyles } : {})
};

const frame = document.querySelector<HTMLIFrameElement>('#frame')!;
const composer = document.querySelector<HTMLElement>('#composer')!;

/**
 * Sizes the frame as the host says (the part card: as tall as it reports, within the cap), and the
 * message box over its bottom inset.
 */
function layout() {
	const given = (context.containerDimensions ?? {}) as Record<string, number | undefined>;
	frame.style.width = `${given.width ?? given.maxWidth ?? 800}px`;
	const fits =
		(frameName === 'part' || frameName === 'diagnostic') &&
		given.height === undefined &&
		reportedHeight !== undefined
			? Math.min(reportedHeight, given.maxHeight ?? Number.POSITIVE_INFINITY)
			: undefined;
	frame.style.height = `${fits ?? given.height ?? given.maxHeight ?? 900}px`;
	const bottom = context.safeAreaInsets?.bottom ?? 0;
	composer.style.width = frame.style.width;
	composer.style.height = `${bottom}px`;
	composer.style.top = `${frame.offsetTop + frame.offsetHeight - bottom}px`;
	composer.hidden = bottom === 0;
}
layout();

/** One request (or size notification) the frame sent, as the host received it. */
interface Call {
	readonly method: string;
	readonly params: unknown;
}
const calls: Call[] = [];
/** What a method answers from now on; 'error' makes it fail. */
const answers = new Map<string, unknown>();

/** Records a request, with its `_meta` (the SDK hands that over apart), and gives its answer. */
function receive<T>(method: string, given: unknown, extra: unknown, fallback: () => T): T {
	const meta = (extra as { mcpReq?: { _meta?: unknown } } | undefined)?.mcpReq?._meta;
	const recorded =
		meta && typeof meta === 'object' && Object.keys(meta).length > 0
			? { ...(given as object), _meta: meta }
			: given;
	calls.push({ method, params: JSON.parse(JSON.stringify(recorded ?? null)) });
	if (!answers.has(method)) return fallback();
	const answer = answers.get(method);
	if (answer === 'error') throw new Error(`The stub host failed ${method}.`);
	return answer as T;
}

const bridge = new AppBridge(
	null,
	{ name: profile.name, version: profile.version ?? '1.0.0' },
	profile.capabilities,
	{
		hostContext: context
	}
);

let initializations = 0;
const initialized = Promise.withResolvers<void>();
bridge.oninitialized = () => {
	initializations += 1;
	initialized.resolve();
	if (params.get('result') === 'init')
		void bridge.sendToolResult({
			content: [{ type: 'text', text: 'opened at initialize' }],
			structuredContent: { opened: 'init' }
		});
};

/**
 * Changes the host context as a host would; only the changed fields are sent. A new theme without
 * styles brings that theme's style variables, where the profile has them.
 */
function update(partial: McpUiHostContext) {
	const themed =
		(partial.theme === 'light' || partial.theme === 'dark') && !('styles' in partial)
			? stylesFor(partial.theme)
			: undefined;
	context = { ...context, ...partial, ...(themed ? { styles: themed } : {}) };
	layout();
	bridge.setHostContext(context);
}

bridge.onmessage = async (request, extra) => receive('ui/message', request, extra, () => ({}));
bridge.onopenlink = async (request, extra) => receive('ui/open-link', request, extra, () => ({}));
bridge.ondownloadfile = async (request, extra) =>
	receive('ui/download-file', request, extra, () => ({}));
bridge.onupdatemodelcontext = async (request, extra) =>
	receive('ui/update-model-context', request, extra, () => ({}));
bridge.onrequestdisplaymode = async (request, extra) => {
	const answer = receive('ui/request-display-mode', request, extra, () => {
		// A mode the host lists is granted, and the context says so; any other leaves it as it is.
		const listed = (context.availableDisplayModes ?? []).includes(request.mode);
		if (listed && request.mode !== context.displayMode) update({ displayMode: request.mode });
		return { mode: listed ? request.mode : (context.displayMode ?? 'inline') };
	});
	return answer;
};
bridge.oncalltool = async (request, extra) =>
	receive('tools/call', request, extra, () => ({
		content: [{ type: 'text' as const, text: `${profile.name} ran ${request.name}` }],
		structuredContent: { tool: request.name, arguments: request.arguments ?? {} }
	}));
bridge.onsizechange = (size) => {
	calls.push({ method: 'ui/notifications/size-changed', params: { ...size } });
	if ((frameName === 'part' || frameName === 'diagnostic') && typeof size.height === 'number') {
		reportedHeight = size.height;
		layout();
	}
};

// Listen first, then load the frame, so its first message isn't missed.
await bridge.connect(new PostMessageTransport(frame.contentWindow!, frame.contentWindow!));
frame.src = `../${frameName}/index.html`;

Object.assign(window, {
	harness: {
		/** Resolves once the frame has connected. */
		initialized: initialized.promise,
		/** How many times a frame has initialized with this host. */
		get initializations() {
			return initializations;
		},
		/** The host context as it stands now. */
		get context() {
			return context;
		},
		/** Every request the frame made, in order (and size notifications). */
		calls,
		/** What a method answers from now on, or 'error' to fail it; `undefined` restores it. */
		respond(method: string, answer: unknown) {
			if (answer === undefined) answers.delete(method);
			else answers.set(method, answer);
		},
		update,
		toolInput(args: Record<string, unknown>) {
			return bridge.sendToolInput({ arguments: args });
		},
		toolInputPartial(args: Record<string, unknown>) {
			return bridge.sendToolInputPartial({ arguments: args });
		},
		toolResult(result: Parameters<AppBridge['sendToolResult']>[0]) {
			return bridge.sendToolResult(result);
		},
		toolCancelled(reason?: string) {
			return bridge.sendToolCancelled(reason === undefined ? {} : { reason });
		}
	}
});
