// A Knead download as MCP resource contents, for ext-apps' `ui/download-file`: text or a Blob
// embedded at `file:///<name>`, a `data:` URL decoded and embedded, an http(s) URL linked for the
// host to fetch. Any other URL fails. Pure apart from reading a Blob, and it runs under Node too,
// so it is tested on its own.
import type { McpUiDownloadFileRequest } from '@modelcontextprotocol/ext-apps';
import type { KneadDownload } from '@kneadui/core/host';

export type DownloadContents = McpUiDownloadFileRequest['params']['contents'];

/** The file's address inside the request: its name, percent-encoded, under `file:///`. */
const fileUri = (name: string) => `file:///${encodeURIComponent(name)}`;

/** Bytes as base64, in chunks so a large file doesn't overflow the argument list. */
function base64Of(bytes: Uint8Array): string {
	let binary = '';
	for (let start = 0; start < bytes.length; start += 0x8000)
		binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
	return btoa(binary);
}

/** A `data:` URL's type and body: base64 kept as it is, anything else percent-decoded to text. */
function dataUrlOf(
	url: string
):
	| { mimeType: string | undefined; base64: string }
	| { mimeType: string | undefined; text: string } {
	const comma = url.indexOf(',');
	if (comma === -1) throw new Error('The data: URL has no body.');
	const header = url.slice('data:'.length, comma).split(';');
	const body = url.slice(comma + 1);
	const mimeType = header[0] ? header[0].trim().toLowerCase() : undefined;
	if (header.slice(1).some((part) => part.trim().toLowerCase() === 'base64')) {
		const base64 = decodeURIComponent(body).replace(/\s+/g, '');
		// Checked here, so a broken URL fails before the host is asked.
		atob(base64);
		return { mimeType, base64 };
	}
	return { mimeType, text: decodeURIComponent(body) };
}

/** What `ui/download-file` carries for one Knead download; throws for a URL it can't carry. */
export async function downloadContentsOf(file: KneadDownload): Promise<DownloadContents> {
	if (!file || typeof file !== 'object' || typeof file.name !== 'string')
		throw new Error('A download needs a name.');
	const { name } = file;
	const uri = fileUri(name);

	if ('data' in file) {
		const { data } = file;
		if (typeof data === 'string')
			return [
				{ type: 'resource', resource: { uri, mimeType: file.mimeType ?? 'text/plain', text: data } }
			];
		if (typeof Blob !== 'undefined' && data instanceof Blob) {
			const blob = base64Of(new Uint8Array(await data.arrayBuffer()));
			const mimeType = file.mimeType ?? (data.type || 'application/octet-stream');
			return [{ type: 'resource', resource: { uri, mimeType, blob } }];
		}
		throw new Error('A download’s data is text or a Blob.');
	}

	const url = typeof file.url === 'string' ? file.url.trim() : '';
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		throw new Error('The download’s URL is not a URL.');
	}
	if (parsed.protocol === 'data:') {
		const decoded = dataUrlOf(url);
		return [
			'base64' in decoded
				? {
						type: 'resource',
						resource: {
							uri,
							mimeType: decoded.mimeType ?? 'application/octet-stream',
							blob: decoded.base64
						}
					}
				: {
						type: 'resource',
						resource: { uri, mimeType: decoded.mimeType ?? 'text/plain', text: decoded.text }
					}
		];
	}
	if (parsed.protocol === 'http:' || parsed.protocol === 'https:')
		return [{ type: 'resource_link', uri: parsed.href, name }];
	throw new Error('Only http, https and data: URLs download.');
}
