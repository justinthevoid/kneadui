// Telegram without its script, the pure parts: the launch data in the fragment, dark or light. The
// events themselves are tested in a browser (apps/showcase/tests/web/telegram.e2e.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	connectTelegramWebView,
	launchParamsOf,
	pageWebApp,
	schemeOf
} from '../src/lib/telegram-webview.ts';

test('launch data is read from the fragment, on its own or after a route', () => {
	for (const hash of ['#tgWebAppVersion=8.0&tgWebAppData=a%3D1', '#/home?tgWebAppVersion=8.0'])
		assert.equal(launchParamsOf(hash).get('tgWebAppVersion'), '8.0');
	assert.equal(launchParamsOf('#tgWebAppData=a%3D1%26b%3D2').get('tgWebAppData'), 'a=1&b=2');
	assert.equal(launchParamsOf('').has('tgWebAppVersion'), false);
});

test('a dark background means dark', () => {
	assert.equal(schemeOf('#17212b'), 'dark');
	assert.equal(schemeOf('#ffffff'), 'light');
	for (const bad of [undefined, 'red', '#fff', 1]) assert.equal(schemeOf(bad), undefined);
});

test('on a server there is no Telegram', () => {
	assert.equal(pageWebApp(), undefined);
	assert.equal(connectTelegramWebView(), undefined);
});
