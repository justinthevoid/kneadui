import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missingNames, propNames, readSurface, recordFile } from '../scripts/public-surface.mjs';

const recorded = JSON.parse(readFileSync(recordFile, 'utf8'));

test('every recorded public name is still part of core (AD-15)', () => {
	const missing = missingNames(recorded, readSurface());
	assert.deepEqual(
		missing,
		[],
		`Public names disappeared: ${missing.join(', ')}. Keep a working alias until the next major version, ` +
			'or regenerate public-surface.json deliberately with `bun run surface`.'
	);
});

test('a dropped export, prop or token is named, and an added name is not', () => {
	const current = readSurface();
	const reduced = structuredClone(current);
	reduced.exports = reduced.exports.filter((name) => name !== 'ThemeProvider');
	reduced.subpaths = reduced.subpaths.filter((name) => name !== './structure.css');
	reduced.props.Button = reduced.props.Button.filter((name) => name !== 'variant');
	reduced.tokens = reduced.tokens.filter((name) => name !== '--knead-accent');
	reduced.templates.exports = reduced.templates.exports.filter((name) => name !== 'DashboardTile');
	reduced.templates.props.Dashboard = ['tiles'];
	delete reduced.templates.props.Settings;
	reduced.exports.push('SomethingNew');

	assert.deepEqual(missingNames(current, reduced), [
		'exports ThemeProvider',
		'subpaths ./structure.css',
		'tokens --knead-accent',
		'prop Button.variant',
		'templates DashboardTile',
		...current.templates.props.Dashboard.filter((name) => name !== 'tiles').map(
			(name) => `prop Dashboard.${name}`
		),
		'template Settings',
		...current.templates.props.Settings.map((name) => `prop Settings.${name}`)
	]);
});

test('quoted prop names and every template are read', () => {
	assert.deepEqual(
		propNames(`let { label, 'aria-pressed': pressed, "data-id": id = 1 }: Props = $props();`),
		['aria-pressed', 'data-id', 'label']
	);
	const { props, templates } = readSurface();
	assert.ok(props.Tooltip.includes('aria-pressed'));
	// A template is recorded the moment templates/index.ts exports it.
	assert.deepEqual(
		Object.keys(templates.props).sort(),
		[
			...readFileSync(new URL('../src/lib/templates/index.ts', import.meta.url), 'utf8').matchAll(
				/default as (\w+)/g
			)
		]
			.map((match) => match[1])
			.sort()
	);
	assert.ok(templates.props.Dashboard.includes('tiles'));
	assert.ok(templates.exports.includes('DashboardTile'));
});
