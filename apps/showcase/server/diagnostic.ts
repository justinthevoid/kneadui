// Private, explicitly opened diagnostic resource. No global entrypoint, no
// server-side measurement claim, no tool accepting raw host context.
import {
	RESOURCE_MIME_TYPE,
	registerAppResource,
	registerAppTool
} from '@modelcontextprotocol/ext-apps/server';
import { ResourceTemplate, type McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import type { Log } from './showcase.ts';
import type { Widget } from './widget.ts';

export const diagnosticToolName = 'knead.showcase.host_diagnostics';
export const diagnosticResourceMeta = {
	ui: { csp: {}, prefersBorder: false },
	'openai/widgetDescription':
		'Knead inline host diagnostics with a local, user-controlled measurement capture.',
	'openai/ui': { availableDisplayModes: ['inline'] }
};

export function registerDiagnostic(
	server: McpServer,
	widget: Widget,
	version: string,
	revision: string | null,
	log: Log
) {
	const receipt = { version, advertisedResourceUri: widget.uri, serverRevision: revision };
	const contents = (uri: string) => {
		log('showcase.diagnostic-resource-read', { ...receipt, alias: uri !== widget.uri });
		return {
			contents: [
				{ uri, mimeType: RESOURCE_MIME_TYPE, text: widget.html, _meta: diagnosticResourceMeta }
			]
		};
	};
	registerAppResource(
		server,
		'Knead host diagnostics',
		widget.uri,
		{
			description: 'Frame-local host diagnostics; capture stays local until explicitly shared.',
			mimeType: RESOURCE_MIME_TYPE,
			_meta: diagnosticResourceMeta
		},
		async () => contents(widget.uri)
	);
	server.registerResource(
		'Knead host diagnostics (earlier address)',
		new ResourceTemplate('ui://knead/{version}/diagnostic/{digest}', { list: undefined }),
		{ mimeType: RESOURCE_MIME_TYPE, _meta: diagnosticResourceMeta },
		async (uri) => contents(uri.href)
	);
	registerAppTool(
		server,
		diagnosticToolName,
		{
			title: 'Knead host diagnostics',
			description:
				'Open a read-only inline Knead host diagnostic. The frame shows its own build, geometry, insets and capabilities. The user can explicitly capture, copy or draft a measurement report. Opening the tool does not collect or upload measurements.',
			inputSchema: z.object({}),
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
				idempotentHint: true
			},
			_meta: {
				ui: { resourceUri: widget.uri },
				'openai/toolInvocation/invoking': 'Opening host diagnostics',
				'openai/toolInvocation/invoked': 'Host diagnostics are open'
			}
		},
		async () => {
			log('showcase.tool', { tool: diagnosticToolName, ...receipt });
			return {
				content: [
					{
						type: 'text' as const,
						text: 'Knead host diagnostics are open. Capture is local until explicitly shared.'
					}
				],
				structuredContent: receipt
			};
		}
	);
}
