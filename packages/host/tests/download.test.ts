// A Knead download as MCP resource contents for ui/download-file.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { downloadContentsOf } from '../src/lib/download.ts';

test('text is embedded at file:/// with its name encoded', async () => {
	assert.deepEqual(await downloadContentsOf({ name: 'a b.txt', data: 'hi' }), [
		{
			type: 'resource',
			resource: { uri: 'file:///a%20b.txt', mimeType: 'text/plain', text: 'hi' }
		}
	]);
	assert.deepEqual(await downloadContentsOf({ name: 'x.csv', data: 'a,b', mimeType: 'text/csv' }), [
		{ type: 'resource', resource: { uri: 'file:///x.csv', mimeType: 'text/csv', text: 'a,b' } }
	]);
});

test('a Blob is embedded as base64 with its own type', async () => {
	const blob = new Blob([new Uint8Array([0, 1, 2, 255])], { type: 'application/x-test' });
	assert.deepEqual(await downloadContentsOf({ name: 'b.bin', data: blob }), [
		{
			type: 'resource',
			resource: { uri: 'file:///b.bin', mimeType: 'application/x-test', blob: 'AAEC/w==' }
		}
	]);
	assert.deepEqual(await downloadContentsOf({ name: 'c', data: new Blob(['hi']) }), [
		{
			type: 'resource',
			resource: { uri: 'file:///c', mimeType: 'application/octet-stream', blob: 'aGk=' }
		}
	]);
});

test('a data: URL is decoded: base64 stays a blob, anything else becomes text', async () => {
	assert.deepEqual(await downloadContentsOf({ name: 'p.png', url: 'data:image/png;base64,AAEC' }), [
		{ type: 'resource', resource: { uri: 'file:///p.png', mimeType: 'image/png', blob: 'AAEC' } }
	]);
	assert.deepEqual(await downloadContentsOf({ name: 't.txt', url: 'data:,hello%20there' }), [
		{
			type: 'resource',
			resource: { uri: 'file:///t.txt', mimeType: 'text/plain', text: 'hello there' }
		}
	]);
	await assert.rejects(downloadContentsOf({ name: 'x', url: 'data:;base64,@@@' }));
});

test('an http(s) URL is linked for the host to fetch; any other scheme fails', async () => {
	assert.deepEqual(await downloadContentsOf({ name: 'r.pdf', url: 'https://example.com/r.pdf' }), [
		{ type: 'resource_link', uri: 'https://example.com/r.pdf', name: 'r.pdf' }
	]);
	await assert.rejects(downloadContentsOf({ name: 'x', url: 'javascript:alert(1)' }));
	await assert.rejects(downloadContentsOf({ name: 'x', url: 'file:///etc/passwd' }));
	await assert.rejects(downloadContentsOf({ name: 'x', url: 'not a url' }));
});
