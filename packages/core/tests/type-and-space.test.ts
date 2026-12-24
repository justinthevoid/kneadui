import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// Figtree, the type scale, corner roles and spacing come from the theme, at DESIGN.md's
// values on the desktop and the phone, with the old names kept (AD-15).
const theme = readFileSync(new URL('../../theme-knead/theme.css', import.meta.url), 'utf8');
const structure = readFileSync(new URL('../src/lib/styles/structure.css', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const thirdParty = JSON.parse(
	readFileSync(new URL('../third-party.json', import.meta.url), 'utf8')
);

/** The custom properties in the block that opens with `opening`, up to its first closing brace. */
function declarations(opening: string): Record<string, string> {
	const start = theme.indexOf(opening);
	assert.notEqual(start, -1, `missing ${opening}`);
	const body = theme.slice(start + opening.length, theme.indexOf('}', start + opening.length));
	const values: Record<string, string> = {};
	for (const match of body.matchAll(/(--knead-[a-z0-9-]+):\s*([^;]+);/g))
		values[match[1]] = match[2].replace(/\s+/g, ' ').trim();
	return values;
}

const desktop = declarations('\t[data-knead-theme] {\n');
const phone = {
	...desktop,
	...declarations('@media (max-width: 40rem) {\n\t\t[data-knead-theme] {\n')
};

// DESIGN.md's Typography table: [size, weight, tracking, leading] on the desktop, size on the phone.
const roles: Record<string, [string, string, string | null, string | null, string]> = {
	eyebrow: ['15px', '650', '0.16em', null, '12.5px'],
	date: ['53.7px', '500', '-0.01em', '1.05', '28.9px'],
	headline: ['25.9px', '400', null, '1.3', '18px'],
	section: ['21.6px', '650', null, null, '18px'],
	title: ['25.9px', '600', null, '1.2', '18px'],
	body: ['18px', '400', null, '1.45', '15px'],
	meta: ['15px', '450', null, null, '12.5px'],
	label: ['13.5px', '650', '0.08em', null, '11.4px'],
	'number-xl': ['92.9px', '300', '-0.03em', null, '49.1px'],
	'number-l': ['37.3px', '600', '-0.01em', null, '24.1px'],
	'number-m': ['25.9px', '600', null, null, '21.6px']
};

test("each type role is DESIGN.md's on the desktop and the phone", () => {
	for (const [role, [size, weight, tracking, leading, phoneSize]] of Object.entries(roles)) {
		const name = `--knead-type-${role}`;
		assert.equal(desktop[`${name}-size`], size, `${role} size`);
		assert.equal(desktop[`${name}-weight`], weight, `${role} weight`);
		assert.equal(desktop[`${name}-tracking`] ?? null, tracking, `${role} tracking`);
		assert.equal(desktop[`${name}-leading`] ?? null, leading, `${role} leading`);
		assert.equal(phone[`${name}-size`], phoneSize, `${role} phone size`);
	}
	// 18px at ratio 1.2: each step up from the body is a power of 1.2 (to DESIGN.md's rounding).
	for (const [role, power] of [
		['section', 1],
		['title', 2],
		['date', 6]
	] as const)
		assert.ok(Math.abs(parseFloat(desktop[`--knead-type-${role}-size`]) - 18 * 1.2 ** power) < 0.1);
	assert.equal(desktop['--knead-font-numeric'], 'tabular-nums');
});

test('Figtree comes first, and the old font name follows it', () => {
	assert.match(desktop['--knead-font-sans'], /^'Figtree', ui-sans-serif, system-ui/);
	assert.equal(desktop['--knead-font-body'], 'var(--knead-font-sans)');
});

test("the corner roles are DESIGN.md's, and the old corner names follow them", () => {
	assert.deepEqual(
		['inner', 'element', 'container', 'page', 'full'].map(
			(role) => desktop[`--knead-radius-${role}`]
		),
		['8px', '12px', '20px', '28px', '9999px']
	);
	assert.equal(desktop['--knead-radius-sm'], 'var(--knead-radius-element)');
	assert.equal(desktop['--knead-radius-md'], 'var(--knead-radius-container)');
	assert.equal(desktop['--knead-radius-lg'], 'var(--knead-radius-page)');
	assert.equal(desktop['--knead-radius-pill'], 'var(--knead-radius-full)');
});

test("the spacing is DESIGN.md's on the desktop and the phone", () => {
	const expected = {
		'--knead-space-page-top': ['60px', '60px'],
		'--knead-space-page-x': ['96px', '16px'],
		'--knead-space-page-bottom': ['148px', '148px'],
		'--knead-space-composer-inset': ['120px', '120px'],
		'--knead-space-section-gap': ['40px', '40px'],
		'--knead-space-stack-gap': ['16px', '14px'],
		'--knead-space-card-pad-block': ['24px', '24px'],
		'--knead-space-card-pad-inline': ['28px', '28px'],
		'--knead-space-widget-pad': ['28px', '18px'],
		'--knead-space-widget-pad-compact-block': ['22px', '16px'],
		'--knead-space-widget-pad-compact-inline': ['24px', '16px'],
		'--knead-space-panel-pad': ['44px', '44px'],
		'--knead-board-columns': ['12', '12'],
		'--knead-board-rows': ['4', '4'],
		'--knead-board-column-gap': ['24px', '24px'],
		'--knead-board-row-gap': ['20px', '20px']
	};
	for (const [token, [wide, narrow]] of Object.entries(expected)) {
		assert.equal(desktop[token], wide, token);
		assert.equal(phone[token], narrow, `${token} on the phone`);
	}
});

test('the density variants set the new spacing names', () => {
	for (const density of ['compact', 'touch']) {
		const values = declarations(`[data-knead-theme][data-density='${density}'] {\n`);
		assert.ok(values['--knead-space-stack-gap'], `${density} sets the stack gap`);
	}
});

test('core bundles Figtree: the file ships, structure.css loads it locally, and its licence goes with it', () => {
	const font = new URL('../src/lib/fonts/figtree-latin-wght-normal.woff2', import.meta.url);
	assert.ok(existsSync(font));
	assert.equal(readFileSync(font).subarray(0, 4).toString('latin1'), 'wOF2');
	assert.match(structure, /@font-face\s*{[^}]*font-family: 'Figtree';/);
	assert.match(structure, /src: url\('\.\.\/fonts\/figtree-latin-wght-normal\.woff2'\)/);
	assert.doesNotMatch(structure, /url\(['"]?https?:/);
	assert.match(
		readFileSync(new URL('../licenses/figtree-LICENSE', import.meta.url), 'utf8'),
		/SIL Open Font License, Version 1\.1/
	);
	assert.ok(manifest.files.includes('licenses'));
	const entry = thirdParty.vendored.find(
		(item: { name: string }) => item.name === '@fontsource-variable/figtree'
	);
	assert.equal(entry?.license, 'OFL-1.1');
	assert.deepEqual(entry?.files, ['dist/fonts/figtree-latin-wght-normal.woff2']);
});
