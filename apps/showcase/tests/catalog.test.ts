// The gallery's catalog against core: every component core exports by default (ThemeProvider
// and child parts such as MenuItem aside) is one catalog part, and nothing else is; each part has
// a states component.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { catalog, partGroups } from '../widget/catalog.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const coreIndex = path.resolve(here, '../../../packages/core/src/lib/index.ts');

/** Components that live inside another part and show in its panel, not on a tile of their own. */
const childParts = new Set(['MenuItem', 'MenuSeparator', 'Widget']);

/** The names core's index exports as `default as X`, ThemeProvider and child parts aside. */
function coreParts(): string[] {
	const source = readFileSync(coreIndex, 'utf8');
	return [...source.matchAll(/export\s*\{\s*default as (\w+)\s*\}/g)]
		.map((match) => match[1])
		.filter((name) => name !== 'ThemeProvider' && !childParts.has(name));
}

test("the catalog names exactly core's parts", () => {
	const core = coreParts();
	assert.ok(core.length >= 27, `core exports ${core.length} parts`);
	assert.deepEqual(catalog.map((part) => part.name).sort(), [...core].sort());
});

test('each part is listed once, by group, with a summary and at least two states', () => {
	const ids = catalog.map((part) => part.id);
	assert.equal(new Set(ids).size, ids.length, 'ids are unique');
	const groupOrder = catalog.map((part) => partGroups.indexOf(part.group));
	assert.deepEqual(
		groupOrder,
		[...groupOrder].sort((a, b) => a - b),
		'grouped in order'
	);
	for (const part of catalog) {
		assert.match(part.id, /^[a-z]+(-[a-z]+)*$/, part.name);
		assert.ok(part.summary.length > 0, part.name);
		assert.ok(part.states.length >= 2, `${part.name} has more than one state`);
		assert.equal(new Set(part.states).size, part.states.length, `${part.name}'s states are unique`);
	}
});

test('each part has a states component, and there are no others', () => {
	const folder = path.resolve(here, '../widget/parts');
	const components = readdirSync(folder)
		.filter((name) => name.endsWith('States.svelte'))
		.map((name) => name.replace(/States\.svelte$/, ''))
		.sort();
	assert.deepEqual(components, catalog.map((part) => part.name).sort());
	const registry = readFileSync(path.join(folder, 'index.ts'), 'utf8');
	for (const part of catalog)
		assert.match(
			registry,
			new RegExp(`['"]?${part.id}['"]?: ${part.name}States\\b`),
			`${part.id} is registered`
		);
});
