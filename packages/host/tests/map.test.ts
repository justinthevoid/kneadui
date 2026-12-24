// The MCP Apps host context, mapped onto Knead's host port: what the host says and nothing more.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	bottomInsetOf,
	chatgptComposerClearance,
	capabilitiesOf,
	colorsOf,
	deepLinkOf,
	displayModeOf,
	displayModesOf,
	forbidsFloatingPanels,
	localeOf,
	mergeContext,
	messageParamsOf,
	requestableModes,
	sizeOf,
	themeOf,
	toolNameOf,
	toolResultOf,
	mcpAppsColorVariables
} from '../src/lib/map.ts';

test('a fixed container is exact in both dimensions', () => {
	const context = { containerDimensions: { width: 1200, height: 900 } };
	assert.deepEqual(sizeOf(context, 'width'), { kind: 'exact', px: 1200 });
	assert.deepEqual(sizeOf(context, 'height'), { kind: 'exact', px: 900 });
});

test('a capped width is max, and a height the host leaves out stays undefined', () => {
	const context = { containerDimensions: { maxWidth: 760 } };
	assert.deepEqual(sizeOf(context, 'width'), { kind: 'max', px: 760 });
	assert.equal(sizeOf(context, 'height'), undefined);
});

test('no container dimensions, or unusable ones, give no size', () => {
	assert.equal(sizeOf({}, 'width'), undefined);
	assert.equal(sizeOf(undefined, 'height'), undefined);
	const broken = { containerDimensions: { width: Number.NaN, maxHeight: -4 } } as never;
	assert.equal(sizeOf(broken, 'width'), undefined);
	assert.equal(sizeOf(broken, 'height'), undefined);
});

test('the theme is the host’s, or undefined for the system to fill in', () => {
	assert.equal(themeOf({ theme: 'dark' }), 'dark');
	assert.equal(themeOf({ theme: 'light' }), 'light');
	assert.equal(themeOf({ theme: 'sepia' } as never), undefined);
	assert.equal(themeOf(undefined), undefined);
});

test('the display mode and the modes offered', () => {
	assert.equal(displayModeOf({ displayMode: 'fullscreen' }), 'fullscreen');
	assert.equal(displayModeOf({}), 'inline');
	assert.deepEqual(
		displayModesOf({ displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'] }),
		['inline', 'fullscreen']
	);
	assert.deepEqual(displayModesOf({ displayMode: 'fullscreen' }), ['fullscreen']);
	assert.deepEqual(displayModesOf({ availableDisplayModes: ['tab' as never] }), ['inline']);
});

test('the bottom inset is the bottom safe area, 0 when the host gives none', () => {
	assert.equal(bottomInsetOf({ safeAreaInsets: { top: 0, right: 0, bottom: 96, left: 0 } }), 96);
	assert.equal(bottomInsetOf({}), 0);
	assert.equal(bottomInsetOf(undefined), 0);
});

test('ChatGPT fullscreen keeps its floating composer clear; inline and other hosts don’t', () => {
	const inset = (bottom: number) => ({ top: 0, right: 0, bottom, left: 0 });
	const fullscreen = (bottom: number) => ({
		displayMode: 'fullscreen' as const,
		safeAreaInsets: inset(bottom)
	});
	assert.equal(chatgptComposerClearance, 112);
	assert.equal(bottomInsetOf(fullscreen(0), 'chatgpt'), 112);
	assert.equal(bottomInsetOf(fullscreen(0), 'ChatGPT Desktop'), 112);
	assert.equal(bottomInsetOf(fullscreen(140), 'chatgpt'), 140);
	assert.equal(bottomInsetOf({ displayMode: 'inline', safeAreaInsets: inset(8) }, 'chatgpt'), 8);
	assert.equal(bottomInsetOf(fullscreen(0), 'Claude'), 0);
	assert.equal(bottomInsetOf(fullscreen(24), 'Codex'), 24);
	assert.equal(bottomInsetOf(fullscreen(0)), 0);
});

test('a context change replaces only the fields it carries', () => {
	const before = {
		theme: 'light' as const,
		displayMode: 'fullscreen' as const,
		containerDimensions: { width: 1280, height: 1340 }
	};
	const after = mergeContext(before, {
		theme: 'dark',
		safeAreaInsets: { top: 0, right: 0, bottom: 96, left: 0 }
	});
	assert.equal(themeOf(after), 'dark');
	assert.equal(bottomInsetOf(after), 96);
	assert.equal(displayModeOf(after), 'fullscreen');
	assert.deepEqual(sizeOf(after, 'width'), { kind: 'exact', px: 1280 });
	assert.equal(mergeContext(before, undefined), before);
});

test('the locale is the host’s as given, or undefined for the port to fill in', () => {
	assert.equal(localeOf({ locale: 'en-GB' }), 'en-GB');
	assert.equal(localeOf({ locale: '' }), undefined);
	assert.equal(localeOf({ locale: 42 } as never), undefined);
	assert.equal(localeOf(undefined), undefined);
});

/** The capabilities offered, as the sorted list of names marked true. */
const offered = (offers: Record<string, boolean | undefined>) =>
	Object.keys(offers)
		.filter((name) => offers[name] === true)
		.sort();

const both = ['inline', 'fullscreen'] as const;

test('ChatGPT: what it reports and window.openai give its offers', () => {
	const offers = capabilitiesOf({
		connected: true,
		hostCapabilities: {
			serverTools: {},
			message: {},
			experimental: { 'openai/message': {} },
			openLinks: {},
			updateModelContext: {}
		},
		context: { displayMode: 'fullscreen', availableDisplayModes: ['inline', 'fullscreen'] },
		hostName: 'ChatGPT',
		frameModes: both,
		widgetState: true
	});
	assert.deepEqual(
		offered(offers),
		[
			'callTool',
			'draftMessage',
			'floatingPanels',
			'openLink',
			'reportSize',
			'requestDisplayMode',
			'sendMessage',
			'updateModelContext',
			'viewState'
		].sort()
	);
	assert.equal(offers.haptics, false);
	assert.equal(offers.back, false);
});

test('Claude: no floating panels in any mode, no drafts, no view state', () => {
	for (const displayMode of ['inline', 'fullscreen'] as const) {
		const offers = capabilitiesOf({
			connected: true,
			hostCapabilities: { message: {}, openLinks: {}, downloadFile: {}, serverTools: {} },
			context: { displayMode, availableDisplayModes: ['inline', 'fullscreen'] },
			hostName: 'Claude Desktop',
			frameModes: both,
			widgetState: false
		});
		assert.deepEqual(
			offered(offers),
			[
				'callTool',
				'downloadFile',
				'openLink',
				'reportSize',
				'requestDisplayMode',
				'sendMessage'
			].sort()
		);
	}
});

test('a draft needs the message capability as well as openai/message', () => {
	const offers = capabilitiesOf({
		connected: true,
		hostCapabilities: { experimental: { 'openai/message': {} } },
		context: {},
		hostName: 'x',
		frameModes: both,
		widgetState: false
	});
	assert.equal(offers.sendMessage, false);
	assert.equal(offers.draftMessage, false);
});

test('not connected: nothing is offered, whatever the host reported', () => {
	assert.deepEqual(
		capabilitiesOf({
			connected: false,
			hostCapabilities: { message: {}, serverTools: {} },
			context: { availableDisplayModes: ['inline', 'fullscreen'] },
			hostName: 'ChatGPT',
			frameModes: both,
			widgetState: true
		}),
		{}
	);
});

test('a mode is requestable only when host and frame share one other than the current', () => {
	const context = {
		displayMode: 'fullscreen' as const,
		availableDisplayModes: ['inline' as const, 'fullscreen' as const]
	};
	assert.deepEqual(requestableModes(context, both), ['inline']);
	assert.deepEqual(requestableModes(context, ['fullscreen']), []);
	assert.deepEqual(requestableModes({ displayMode: 'inline' }, both), []);
	assert.deepEqual(requestableModes({ availableDisplayModes: ['pip', 'tab' as never] }, both), []);
});

test('only a host named Claude forbids floating panels', () => {
	assert.equal(forbidsFloatingPanels('Claude'), true);
	assert.equal(forbidsFloatingPanels('claude-desktop'), true);
	assert.equal(forbidsFloatingPanels('ChatGPT'), false);
	assert.equal(forbidsFloatingPanels('Codex'), false);
	assert.equal(forbidsFloatingPanels(undefined), false);
});

test('a message is the user’s text; a draft adds openai/message, unsent', () => {
	assert.deepEqual(messageParamsOf('Hi', false), {
		role: 'user',
		content: [{ type: 'text', text: 'Hi' }]
	});
	assert.deepEqual(messageParamsOf('Hi', true), {
		role: 'user',
		content: [{ type: 'text', text: 'Hi' }],
		_meta: { 'openai/message': { target: 'active', send: false } }
	});
});

test('a title labels a draft, and never a message that is sent', () => {
	assert.deepEqual(messageParamsOf('Hi', true, 'Rain').content, [
		{ type: 'text', text: 'Hi', _meta: { 'openai/title': 'Rain' } }
	]);
	assert.deepEqual(messageParamsOf('Hi', false, 'Rain'), messageParamsOf('Hi', false));
});

test('a tool result keeps its content, structured content, error flag and _meta, nothing else', () => {
	const result = {
		content: [{ type: 'text', text: 'x' }],
		structuredContent: { a: 1 },
		isError: true,
		_meta: { token: 'once' },
		extra: 1
	};
	assert.deepEqual(toolResultOf(result), {
		content: [{ type: 'text', text: 'x' }],
		structuredContent: { a: 1 },
		isError: true,
		_meta: { token: 'once' }
	});
	assert.deepEqual(toolResultOf({ structuredContent: [1], _meta: 'x' }), {});
	assert.deepEqual(toolResultOf(undefined), {});
});

test('the opening tool and the deep link, when the host gives usable ones', () => {
	const context = {
		toolInfo: { tool: { name: 'knead.showcase.open', inputSchema: { type: 'object' as const } } },
		'openai/deepLink': { url: '/g/knead/showcase' }
	};
	assert.equal(toolNameOf(context), 'knead.showcase.open');
	assert.equal(deepLinkOf(context), '/g/knead/showcase');
	assert.equal(toolNameOf({}), undefined);
	assert.equal(deepLinkOf({ 'openai/deepLink': { url: 'https://evil.example/' } }), undefined);
	assert.equal(deepLinkOf({ 'openai/deepLink': { url: '//evil.example/' } }), undefined);
	assert.equal(deepLinkOf({ 'openai/deepLink': '/bare' }), undefined);
	// Each of these would parse to another host, or hide part of the path.
	for (const url of ['/\\evil.example/x', '/a\\b', '/\tevil', '/x\n/y', '/x\u0000', '/x\u007f'])
		assert.equal(deepLinkOf({ 'openai/deepLink': { url } }), undefined, JSON.stringify(url));
});

test('the host colours come from ext-apps style variables, mapped onto Knead roles', () => {
	const variables = {
		'--color-background-primary': '#ffffff',
		'--color-background-secondary': '#f3f3f3',
		'--color-background-tertiary': '#eeeeee',
		'--color-text-primary': '#0d0d0d',
		'--color-text-secondary': '#5d5d5d',
		'--color-border-primary': '#e5e5e5',
		'--color-background-inverse': '#0d0d0d',
		'--color-text-inverse': '#ffffff',
		'--color-ring-primary': '#0285ff',
		'--color-text-danger': '#e02e2a',
		'--font-sans': 'system-ui'
	};
	assert.deepEqual(colorsOf({ styles: { variables } as never }), {
		bg: '#ffffff',
		'surface-muted': '#f3f3f3',
		text: '#0d0d0d',
		'text-muted': '#5d5d5d',
		border: '#e5e5e5',
		accent: '#0d0d0d',
		'on-accent': '#ffffff',
		focus: '#0285ff'
	});
	assert.equal(Object.keys(mcpAppsColorVariables).length, 8);
});

test('host colours: strings only, as given; none without style variables', () => {
	const variables = {
		'--color-background-primary': 'light-dark(#faf9f5, #262624)',
		'--color-text-primary': 42,
		'--color-border-primary': undefined,
		'--color-ring-primary': 'url(x)'
	};
	// The port checks the values; the mapping passes strings on untouched.
	assert.deepEqual(colorsOf({ styles: { variables } as never }), {
		bg: 'light-dark(#faf9f5, #262624)',
		focus: 'url(x)'
	});
	assert.equal(colorsOf({}), undefined);
	assert.equal(colorsOf(undefined), undefined);
	assert.equal(colorsOf({ styles: {} }), undefined);
	assert.equal(colorsOf({ styles: { variables: 'red' } as never }), undefined);
});
