// The reference and the pages it needs, without a built site. The packages must be built:
// `bun run build` at the root, or core's and host's `package`.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { docsPages, groups, readBase, readSite } from '../../../scripts/knead-docs-pages.mjs';
import { readReference, readSurfaces } from '../../../scripts/knead-reference.mjs';
import { contents, publicNames, readRules, scopeReset } from '../integration.mjs';

const surfaces = readSurfaces();
const reference = readReference();
const recorded = { ...surfaces.core.props, ...surfaces.core.templates.props };

test('the reference is the release’s: its version, components, props, tokens and exports', () => {
	assert.match(reference.version, /^\d+\.\d+\.\d+/);
	for (const [name, props] of Object.entries(recorded)) {
		const part = reference.components[name];
		assert.ok(part, name);
		const known = new Set(part.props.map((prop) => prop.name));
		assert.deepEqual(
			props.filter((prop) => !known.has(prop)),
			[],
			name
		);
	}
	const tokens = new Set(reference.tokens.map((token) => token.name));
	for (const token of [...surfaces.core.tokens, ...surfaces.theme.tokens])
		assert.ok(tokens.has(token), token);
});

test('a prop has its type, default, kind and binding from the package', () => {
	const props = Object.fromEntries(
		reference.components.Popover.props.map((prop) => [prop.name, prop])
	);
	assert.equal(props.open.bindable, true);
	assert.equal(props.onOpenChange.kind, 'event');
	assert.equal(props.trigger.kind, 'snippet');
	assert.match(
		reference.components.Button.props.find(({ name }) => name === 'variant').type,
		/quiet/
	);
});

test('names kept until 1.0 are marked, with what replaces them', () => {
	assert.match(reference.components.BottomSheet.replacement, /Drawer/);
	const token = reference.tokens.find(({ name }) => name === '--knead-bg');
	assert.equal(token.old, true);
	assert.equal(token.replacement, '--knead-surface-desk');
	assert.equal(
		reference.components.Button.props.find(({ name }) => name === 'variant').old.ghost,
		'quiet'
	);
});

test('every part has a page in a group of the sidebar, and every template has one', () => {
	const pages = docsPages(contents);
	for (const name of Object.keys(recorded)) assert.ok(pages.components[name], name);
	assert.deepEqual(Object.keys(pages.parts), groups);
	assert.equal(pages.templates.length, 4);
});

test('a part without its page is noticed before anything is built', () => {
	const folder = mkdtempSync(path.join(tmpdir(), 'knead-docs-'));
	try {
		cpSync(contents, folder, { recursive: true });
		rmSync(path.join(folder, 'parts/slider.mdx'));
		assert.equal(docsPages(folder).components.Slider, undefined);
		assert.ok(docsPages(folder).components.Switch);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});

test('every kind of public name is asked for', () => {
	const names = publicNames(surfaces);
	for (const name of [
		'export Button',
		'export connectMcpAppsHost',
		'prop Slider.oncommit',
		'token --knead-surface-desk',
		'data-knead slider',
		'data-part trigger',
		'entry @kneadui/core/button',
		'entry @kneadui/host/stubs'
	])
		assert.ok(names.includes(name), name);
});

test('a rule is its title, what it prevents and its text, nested list included', () => {
	const rules = readRules(
		[
			'### AD-1 — One home',
			'',
			'- **Prevents:** copies.',
			'- **Rule:** It has one home:',
			'  - **First.**',
			'',
			'### AD-2 — Unwritten',
			''
		].join('\n')
	);
	assert.deepEqual(rules['AD-1'], {
		title: 'One home',
		rule: 'It has one home:\n  - **First.**',
		prevents: 'copies.'
	});
	assert.deepEqual([rules['AD-2'].rule, rules['AD-2'].prevents], ['', '']);
});

test('every rule a guide cites is written', () => {
	const rules = readRules();
	const cited = docsPages(contents).guides.flatMap((guide) => guide.rules);
	assert.ok(cited.length);
	for (const id of cited) assert.ok(rules[id].rule && rules[id].prevents, id);
});

test('every recorded token is asked for', () => {
	const asked = new Set(publicNames(surfaces));
	for (const token of [...surfaces.core.tokens, ...surfaces.theme.tokens])
		assert.ok(asked.has(`token ${token}`), token);
});

test('the site’s address is empty or a real one', () => {
	assert.equal(readBase(''), '');
	assert.equal(readBase('https://docs.example.com/'), 'https://docs.example.com');
	for (const base of ['http://localhost:4321', 'https://localhost', 'docs.example.com'])
		assert.throws(() => readBase(base), /no public address/);
	// Behind a sign-in it has an address and isn't public.
	const base = 'https://docs.example.com';
	assert.deepEqual(readSite({ base, public: false }), { base, public: false });
	assert.throws(() => readSite({ base }), /needs "public"/);
	assert.throws(() => readSite({ base: '', public: true }), /can't be public/);
});

test('Starlight’s reset is kept out of the parts, and a reset that changed shape is refused', () => {
	const css = scopeReset(
		"@layer starlight.reset {\n\t* {\n\t\tmargin: 0;\n\t}\n\n\thtml[data-theme='light'] {\n\t\tcolor-scheme: light;\n\t}\n}\n"
	);
	assert.match(css, /@scope \(:root\) to \(\.knead-example > \*, \[data-knead\]\)/);
	assert.match(css, /:scope\[data-theme='light'\]/);
	assert.throws(() => scopeReset('* { margin: 0; }'), /changed shape/);
});
