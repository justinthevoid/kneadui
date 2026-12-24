// The pure mapping from Telegram's `WebApp` object: version gates, the look, colours, view state.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	capabilitiesOf,
	cloudKey,
	cloudValueLimit,
	colorsOf,
	hasCloudStorage,
	insideTelegram,
	localeOf,
	lookOf,
	versionAtLeast,
	viewStateOf,
	type TelegramWebApp
} from '../src/lib/telegram-map.ts';

const nothing = () => {};
/** Every method is there whatever the version, as Telegram's script has it. */
const client = (version: string, more: Partial<TelegramWebApp> = {}): TelegramWebApp => ({
	version,
	platform: 'ios',
	openLink: nothing,
	BackButton: { show: nothing, hide: nothing, onClick: nothing, offClick: nothing },
	HapticFeedback: { impactOccurred: nothing },
	isVerticalSwipesEnabled: true,
	enableVerticalSwipes: nothing,
	disableVerticalSwipes: nothing,
	CloudStorage: { getItem: nothing, setItem: nothing },
	...more
});
const offered = (webApp: TelegramWebApp, cloud = hasCloudStorage(webApp)) =>
	Object.entries(capabilitiesOf(webApp, cloud))
		.filter(([, offer]) => offer)
		.map(([name]) => name)
		.sort();

test('versions compare number by number, and one that is no version is never enough', () => {
	assert.ok(versionAtLeast('6.10', '6.9'));
	assert.ok(versionAtLeast('7', '6.9'));
	assert.ok(versionAtLeast('6.9', '6.9'));
	assert.ok(!versionAtLeast('6.1', '6.9'));
	assert.ok(!versionAtLeast('6', '6.1'));
	for (const bad of [undefined, '', 'latest', 8]) assert.ok(!versionAtLeast(bad, '6.0'));
});

test('each client offers what its version has, whatever methods its script shows', () => {
	assert.deepEqual(offered(client('6.0')), ['floatingPanels']);
	assert.deepEqual(offered(client('6.1')), ['back', 'floatingPanels', 'haptics', 'openLink']);
	assert.deepEqual(offered(client('6.8')), offered(client('6.1')));
	const all = ['back', 'floatingPanels', 'haptics', 'openLink', 'viewState'];
	assert.deepEqual(offered(client('6.9')), all);
	assert.deepEqual(offered(client('7.6')), all);
	const swipes = [...all, 'holdSwipes'].sort();
	assert.deepEqual(offered(client('7.7')), swipes);
	assert.deepEqual(offered(client('10.1')), swipes);
	// Swipes that can't be read could be the app's own setting.
	assert.deepEqual(offered(client('8.0', { isVerticalSwipesEnabled: undefined })), all);
	// CloudStorage that didn't answer keeps nothing.
	assert.ok(!offered(client('8.0'), false).includes('viewState'));
	// A version with the methods missing offers none of them.
	assert.deepEqual(offered({ version: '8.0', platform: 'ios' }), ['floatingPanels']);
});

test("Telegram's script in an ordinary browser is not Telegram", () => {
	assert.ok(!insideTelegram(undefined));
	assert.ok(!insideTelegram({ initData: '', platform: 'unknown', version: '6.0' }));
	assert.ok(insideTelegram({ initData: '', platform: 'android' }));
	assert.ok(insideTelegram({ initData: 'user=1' }));
});

test('the look: the stable height, both safe areas, the user’s language, one display mode', () => {
	const look = lookOf(
		client('8.0', {
			initData: new URLSearchParams({
				user: JSON.stringify({ id: 1, language_code: 'pt-br' })
			}).toString(),
			colorScheme: 'dark',
			viewportHeight: 410,
			viewportStableHeight: 700,
			safeAreaInset: { top: 47, bottom: 34 },
			contentSafeAreaInset: { top: 46, bottom: 10, left: Number.NaN }
		})
	);
	assert.deepEqual(look.report, {
		theme: 'dark',
		locale: 'pt-br',
		displayMode: 'fullscreen',
		displayModes: ['fullscreen'],
		height: { kind: 'exact', px: 700 },
		bottomInset: 44,
		colors: {}
	});
	assert.deepEqual(look.insets, { top: 93, right: 0, bottom: 44, left: 0 });
	assert.equal(look.viewportHeight, 410);

	const bare = lookOf({ platform: 'ios' });
	assert.equal(bare.report.theme, undefined);
	assert.equal(bare.report.height, undefined);
	assert.equal(bare.report.bottomInset, 0);
	assert.equal(bare.viewportHeight, undefined);
	for (const bad of [undefined, '', 'user=nope', 'user={}', 'user=%7B%22language_code%22%3A1%7D'])
		assert.equal(localeOf(bad), undefined);
});

test('colours take the first parameter sent, so an older client still gives a full set', () => {
	assert.deepEqual(
		colorsOf({
			section_bg_color: '#111111',
			bg_color: '#000000',
			subtitle_text_color: '#aaaaaa',
			hint_color: '#bbbbbb',
			accent_text_color: '#3399ff',
			link_color: '#0000ff'
		}),
		{ bg: '#111111', 'text-muted': '#aaaaaa', focus: '#3399ff' }
	);
	assert.deepEqual(colorsOf({ bg_color: '#000000', hint_color: '#bbbbbb', link_color: 7 }), {
		bg: '#000000',
		'text-muted': '#bbbbbb'
	});
	assert.deepEqual(colorsOf(undefined), {});
});

test('stored view state is a JSON object or nothing; the key and size are ones Telegram takes', () => {
	assert.deepEqual(viewStateOf('{"a":1}'), { a: 1 });
	for (const bad of ['', '[1]', 'null', '{', undefined]) assert.deepEqual(viewStateOf(bad), {});
	assert.match(cloudKey, /^[A-Za-z0-9_-]{1,128}$/);
	assert.equal(cloudValueLimit, 4096);
});
