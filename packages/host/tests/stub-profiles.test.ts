// The stub profiles: each one coherent, and offering what its host is known to allow (AD-6): no
// floating panels in Claude, floating panels in ChatGPT, and the plain web only what a browser
// does by itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isKneadHostCapability } from '../../core/src/lib/host/normalise.ts';
import { kneadHostStubNames, kneadHostStubProfiles } from '../src/lib/stubs/profiles.ts';

test('there is a profile for each stub name, and only those', () => {
	assert.deepEqual(kneadHostStubNames, [
		'chatgpt',
		'claude-inline',
		'claude-fullscreen',
		'codex',
		'telegram',
		'plain-web'
	]);
	assert.deepEqual(Object.keys(kneadHostStubProfiles).sort(), [...kneadHostStubNames].sort());
});

test('profiles are frozen all the way down, so no test can change a later stub', () => {
	const { chatgpt } = kneadHostStubProfiles;
	assert.ok(Object.isFrozen(chatgpt.report.displayModes));
	assert.ok(Object.isFrozen(chatgpt.capabilities));
	assert.ok(Object.isFrozen(chatgpt.report.viewState));
	assert.ok(Object.isFrozen(kneadHostStubProfiles['claude-inline'].report.width));
});

test('each profile is in a mode it lists, and offers only capabilities from the closed list', () => {
	for (const name of kneadHostStubNames) {
		const { report, capabilities, placeholders } = kneadHostStubProfiles[name];
		// The plain web has no host to name one; the port then says inline.
		assert.equal(report.displayMode === undefined, name === 'plain-web', `${name} names a mode`);
		assert.ok(report.displayModes?.includes(report.displayMode ?? 'inline'), `${name} lists it`);
		for (const capability of capabilities)
			assert.ok(isKneadHostCapability(capability), `${name}: ${capability}`);
		assert.equal(new Set(capabilities).size, capabilities.length, `${name} lists each once`);
		for (const field of placeholders) assert.ok(field in report, `${name} reports ${field}`);
	}
});

test('Claude offers no floating panels, inline or fullscreen; ChatGPT does', () => {
	assert.ok(!kneadHostStubProfiles['claude-fullscreen'].capabilities.includes('floatingPanels'));
	assert.ok(!kneadHostStubProfiles['claude-inline'].capabilities.includes('floatingPanels'));
	assert.ok(kneadHostStubProfiles.chatgpt.capabilities.includes('floatingPanels'));
});

test('the plain web offers only openLink, downloadFile and floatingPanels', () => {
	assert.deepEqual([...kneadHostStubProfiles['plain-web'].capabilities].sort(), [
		'downloadFile',
		'floatingPanels',
		'openLink'
	]);
});

test('offers nobody has verified stay off, and only Telegram offers haptics, Back and its swipes', () => {
	assert.ok(!kneadHostStubProfiles.chatgpt.capabilities.includes('downloadFile'));
	assert.ok(!kneadHostStubProfiles['claude-inline'].capabilities.includes('updateModelContext'));
	assert.ok(!kneadHostStubProfiles.codex.capabilities.includes('updateModelContext'));
	for (const name of kneadHostStubNames)
		for (const capability of ['haptics', 'back', 'holdSwipes'] as const)
			assert.equal(
				kneadHostStubProfiles[name].capabilities.includes(capability),
				name === 'telegram',
				`${name}: ${capability}`
			);
});
