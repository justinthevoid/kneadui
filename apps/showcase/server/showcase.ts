// The showcase's MCP server (R1, R2, R3): knead.showcase.open, ChatGPT's sidebar entrypoint, opens
// the widget, a single self-contained HTML file: Knead's gallery of every part in the kit, and a
// live readout of what the host says about the frame; knead.showcase.show_part shows one part by name as an
// inline card, a second single-file widget. The stdio entry (stdio.ts) builds one per connection.
// Logs never touch stdout, which is the protocol.
import {
	RESOURCE_MIME_TYPE,
	registerAppResource,
	registerAppTool
} from '@modelcontextprotocol/ext-apps/server';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { showcaseIcons, showcaseToolIcons } from './icons.ts';
import { findPart, partNames, partTitles } from './parts.ts';
import type { Widget } from './widget.ts';
import { registerDiagnostic } from './diagnostic.ts';

/** One structured log line; the stdio entry writes them to stderr. */
export type Log = (event: string, fields?: Record<string, unknown>) => void;

export interface ShowcaseOptions {
	readonly version: string;
	/** Server deployment identity, not proof of what a host actually rendered. */
	readonly serverRevision?: string | null;
	/** The widget bundle, read once at startup; `null` when it wasn't built (no tool then). */
	readonly widget: Widget | null;
	/** The part card's bundle; `null` or left out when it wasn't built (no show_part tool then). */
	readonly part?: Widget | null;
	readonly diagnostic?: Widget | null;
	readonly log: Log;
}

export const toolName = 'knead.showcase.open';

export const partToolName = 'knead.showcase.show_part';

const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

/** The part card's resource `_meta`, on its registration and on the content a read returns. */
export const partResourceMeta = {
	ui: { csp: {}, prefersBorder: false },
	'openai/widgetDescription':
		"A card showing one of Knead's parts in its main states is on screen; don't describe it again.",
	// Inline only: the card sits in the conversation, as tall as its content.
	'openai/ui': { availableDisplayModes: ['inline'] }
};

const partName = z.enum(partNames);

/** What show_part returns as `structuredContent`. */
const partResult = z.object({
	asked: z.string().describe('The name as it was asked for.'),
	part: partName
		.nullable()
		.describe('The part shown, or null when Knead has no part by that name.'),
	parts: z.array(partName).describe("Every part Knead's card can show.")
});

/** The widget's resource `_meta`, on its registration and on the content a read returns. */
export const resourceMeta = {
	// The bundle is everything inlined, so the widget fetches nothing: no CSP domains at all.
	ui: { csp: {}, prefersBorder: false },
	// Tells ChatGPT's model what the widget already shows, so it doesn't read it out again.
	'openai/widgetDescription':
		"Knead's showcase is on screen, showing Knead's gallery: every part in the kit, and what the host reports. Don't repeat its contents.",
	'openai/ui': {
		availableDisplayModes: ['fullscreen'],
		preferredDisplayMode: 'fullscreen'
	}
};

const showcaseInstructions =
	"Knead's showcase opens in the host's sidebar with Knead's gallery: every part in the kit, and what the host reports.";
const partInstructions =
	'To show one component (part) by name as a card in the conversation, use knead.showcase.show_part.';
const readsNothing = 'It reads and changes nothing.';

/** Builds the showcase server. One per connection. */
export function createShowcaseServer(options: ShowcaseOptions): McpServer {
	const { version, widget, part = null, log } = options;
	const server = new McpServer(
		// Its title and icon are what ChatGPT shows for the app; the tool carries the sidebar's icon.
		{ name: 'knead-showcase', title: 'Knead showcase', version, icons: showcaseIcons },
		{
			capabilities: { tools: {}, resources: {} },
			// The show_part sentence only when that tool exists (the part card is built).
			instructions: part
				? `${showcaseInstructions} ${partInstructions} ${readsNothing}`
				: `${showcaseInstructions} ${readsNothing}`
		}
	);

	const revision = options.serverRevision;
	const serverRevision = revision && /^[a-f0-9]{40}$/.test(revision) ? revision : null;
	if (widget) {
		registerShowcase(server, widget, version, serverRevision, log);
	} else
		log('showcase.no-widget', { reason: 'dist/widget/index.html is missing; run bun run build' });

	if (part) registerPart(server, part, log);
	else log('showcase.no-part', { reason: 'dist/part/index.html is missing; run bun run build' });

	if (options.diagnostic)
		registerDiagnostic(server, options.diagnostic, version, serverRevision, log);
	return server;
}

/** The showcase widget: its resource, its older addresses and the open tool. */
function registerShowcase(
	server: McpServer,
	widget: Widget,
	version: string,
	serverRevision: string | null,
	log: Log
) {
	const receipt = { version, advertisedResourceUri: widget.uri, serverRevision };
	const contents = (uri: string) => {
		// Record only the canonical address and whether an alias was requested. Do not
		// log arbitrary client-supplied resource paths or claim that a frame rendered.
		log('showcase.resource-read', { ...receipt, alias: uri !== widget.uri });
		return {
			contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: widget.html, _meta: resourceMeta }]
		};
	};

	registerAppResource(
		server,
		'Knead showcase',
		widget.uri,
		{
			description: "Knead's gallery: every part in the kit, and what the host reports.",
			mimeType: RESOURCE_MIME_TYPE,
			_meta: resourceMeta
		},
		async () => contents(widget.uri)
	);
	// A host keeps the widget's address from when it last listed the tools (ChatGPT does until
	// Refresh), and each release changes the digest in it. Every older address still answers, with
	// today's widget, so a release never leaves "App unavailable" behind. Not listed: the current
	// address is the one to use.
	server.registerResource(
		'Knead showcase (an earlier address)',
		new ResourceTemplate(`ui://knead/{version}/${widget.name}/{digest}`, { list: undefined }),
		{ mimeType: RESOURCE_MIME_TYPE, _meta: resourceMeta },
		async (uri) => contents(uri.href)
	);

	registerAppTool(
		server,
		toolName,
		{
			title: 'Knead showcase',
			description:
				"Opens Knead's showcase, Knead's gallery: every part in the kit, and what the host reports.",
			inputSchema: z.object({}),
			annotations: readOnly,
			_meta: {
				ui: { resourceUri: widget.uri },
				// ChatGPT's sidebar entry (OpenAI MCP Extensions). No openai/outputTemplate.
				'openai/ui': { entrypoints: [{ type: 'global' }] },
				'openai/toolInvocation/invoking': 'Opening the Knead showcase',
				'openai/toolInvocation/invoked': 'The Knead showcase is open'
			}
		},
		async () => {
			log('showcase.tool', { tool: toolName, ...receipt });
			return {
				content: [{ type: 'text' as const, text: "Knead's showcase is open." }],
				structuredContent: receipt
			};
		}
	).icons = showcaseToolIcons; // registerAppTool's config has no icons.
}

/** The part card: its resource, its older addresses and the show_part tool. */
function registerPart(server: McpServer, part: Widget, log: Log) {
	const contents = (uri: string) => ({
		contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: part.html, _meta: partResourceMeta }]
	});

	registerAppResource(
		server,
		'Knead part',
		part.uri,
		{
			description: "One of Knead's parts (button, card or popover) in its main states, inline.",
			mimeType: RESOURCE_MIME_TYPE,
			_meta: partResourceMeta
		},
		async () => contents(part.uri)
	);
	// As for the showcase: every older address answers with today's card, unlisted.
	server.registerResource(
		'Knead part (an earlier address)',
		new ResourceTemplate(`ui://knead/{version}/${part.name}/{digest}`, { list: undefined }),
		{ mimeType: RESOURCE_MIME_TYPE, _meta: partResourceMeta },
		async (uri) => contents(uri.href)
	);

	registerAppTool(
		server,
		partToolName,
		{
			title: 'Show a Knead part',
			description:
				"Use this when the user asks to see, show, preview or try one of Knead's components (parts) by name: button, card or popover. It renders an inline card in the conversation showing that part in its main states, or the list of parts when Knead has none by that name. Don't use it to open the whole showcase; that is knead.showcase.open.",
			inputSchema: z.object({
				part: z
					.string()
					.min(1)
					.max(64)
					.describe("The part's name, as the user said it: for example button, card or popover.")
			}),
			outputSchema: partResult,
			annotations: { ...readOnly, idempotentHint: true },
			_meta: {
				ui: { resourceUri: part.uri },
				'openai/toolInvocation/invoking': 'Showing a Knead part',
				'openai/toolInvocation/invoked': 'Showing the Knead part'
			}
		},
		async ({ part: asked }) => {
			const found = findPart(asked) ?? null;
			log('showcase.tool', { tool: partToolName, part: found });
			const text = found
				? `Showing Knead's ${partTitles[found]} as a card.`
				: `Knead has no part called "${asked}". It has: ${partNames.join(', ')}.`;
			return {
				content: [{ type: 'text' as const, text }],
				structuredContent: { asked, part: found, parts: [...partNames] }
			};
		}
	).icons = showcaseToolIcons;
}
