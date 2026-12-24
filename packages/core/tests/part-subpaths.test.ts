// Button, Card, Popover, Menu, Drawer and Icon each have their own sub-path (AD-20),
// @kneadui/core/button, @kneadui/core/card, @kneadui/core/popover, @kneadui/core/menu,
// @kneadui/core/drawer and @kneadui/core/icon. Importing one must not pull in a motion engine:
// walking every relative import from the sub-path's entry, through .ts and .svelte files, reaches
// none. The icon entry reaches no icon set either. Drawer may reach the motion module's drag
// helper and svelte/motion's Spring, which are not engines.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const coreRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lib = path.join(coreRoot, 'src/lib');
const pkg = JSON.parse(readFileSync(path.join(coreRoot, 'package.json'), 'utf8'));

/** Bare specifiers and core files that carry an animation engine. */
const engine = /^(?:motion|@number-flow\/[^/]+|number-flow)(?:\/.*)?$/;
const engineFiles = new Set(
	['motion/animate.ts', 'motion/number-flow.ts', 'motion/NumberFlow.svelte'].map((file) =>
		path.join(lib, file)
	)
);

/** Every import specifier in a source, static or dynamic, type-only included. */
function specifiers(source: string): string[] {
	return [...source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*(['"`])([^'"`]+)\1/g)].map(
		(match) => match[2]
	);
}

/** A relative specifier's source file: .js maps back to .ts, .svelte stays itself. */
function resolveRelative(from: string, specifier: string): string {
	const target = path.resolve(path.dirname(from), specifier);
	for (const candidate of [target, target.replace(/\.js$/, '.ts'), `${target}.ts`]) {
		if (existsSync(candidate) && /\.(ts|svelte)$/.test(candidate)) return candidate;
	}
	throw new Error(`${path.relative(coreRoot, from)} imports ${specifier}, which has no source.`);
}

/** Walks the import graph from entry; returns each file reached and each bare specifier. */
function walk(entry: string) {
	const files = new Set<string>();
	const bare = new Set<string>();
	const queue = [entry];
	while (queue.length) {
		const file = queue.pop()!;
		if (files.has(file)) continue;
		files.add(file);
		for (const specifier of specifiers(readFileSync(file, 'utf8'))) {
			if (specifier.startsWith('.')) queue.push(resolveRelative(file, specifier));
			else bare.add(specifier);
		}
	}
	return { files, bare };
}

/** What an entry reaches that it must not, as readable strings. */
function engineReach(entry: string): string[] {
	const { files, bare } = walk(entry);
	return [
		...[...bare].filter((name) => engine.test(name)).map((name) => `imports ${name}`),
		...[...files]
			.filter((file) => engineFiles.has(file))
			.map((file) => `reaches ${path.relative(lib, file).replaceAll(path.sep, '/')}`)
	];
}

for (const part of [
	'widget-board',
	'code-block',
	'metadata-list',
	'toolbar',
	'status-badge',
	'meter',
	'result-receipt',
	'task-steps',
	'action-notice',
	'select',
	'switch',
	'checkbox',
	'sparkline',
	'file-input',
	'number-input',
	'toast',
	'tooltip',
	'button',
	'card',
	'popover',
	'menu',
	'drawer',
	'dialog',
	'icon',
	'weather',
	'scroll-area',
	'table',
	'skeleton',
	'empty-state',
	'tabs',
	'disclosure',
	'chip',
	'segmented-control',
	'radio-group',
	'media-frame',
	'media-comparison'
]) {
	test(`@kneadui/core/${part} reaches no motion engine`, () => {
		const entry = path.join(lib, `parts/${part}.ts`);
		const { files } = walk(entry);
		assert.ok(files.size >= 2, `the walk followed ${part}.ts into its component`);
		assert.deepEqual(engineReach(entry), []);
	});

	test(`the ./${part} export points at the built ${part} entry, whose source exists`, () => {
		const target = pkg.exports[`./${part}`];
		assert.deepEqual(target, {
			types: `./dist/parts/${part}.d.ts`,
			svelte: `./dist/parts/${part}.js`,
			default: `./dist/parts/${part}.js`
		});
		for (const built of Object.values(target as Record<string, string>)) {
			const source = path.join(
				lib,
				built.replace(/^\.\/dist\//, '').replace(/\.(d\.ts|js)$/, '.ts')
			);
			assert.ok(existsSync(source), `${built} has its source ${path.relative(coreRoot, source)}`);
		}
	});
}

test('@kneadui/core/icon reaches no icon set: the app imports each icon it draws', () => {
	const { bare } = walk(path.join(lib, 'parts/icon.ts'));
	assert.deepEqual(
		[...bare].filter((name) => /^@(?:lucide|jis3r)\//.test(name)),
		[]
	);
	// The parts that draw icons do reach Lucide, one icon file at a time, never a barrel.
	const dialog = walk(path.join(lib, 'components/Dialog.svelte')).bare;
	assert.ok(dialog.has('@lucide/svelte/icons/x'), 'the walk sees the icon Dialog imports');
});

test('@kneadui/core/weather and the root reach no weather icon: the app imports each it draws', () => {
	for (const entry of ['parts/weather.ts', 'index.ts']) {
		const { files } = walk(path.join(lib, entry));
		const icons = [...files].filter((file) =>
			file.startsWith(path.join(lib, 'weather/icons') + path.sep)
		);
		assert.deepEqual(icons, [], `${entry} reaches no file in weather/icons`);
	}
});

test('the ./weather/icons/* export maps each condition to its own built file', () => {
	assert.deepEqual(pkg.exports['./weather/icons/*'], {
		types: './dist/weather/icons/*.d.ts',
		default: './dist/weather/icons/*.js'
	});
	assert.ok(existsSync(path.join(lib, 'weather/icons/rain.ts')), 'rain has its source');
});

test('core imports each icon on its own, never an icon set barrel', () => {
	const { bare } = walk(path.join(lib, 'index.ts'));
	const barrels = [...bare].filter((name) =>
		/^(?:@lucide\/svelte(?:\/icons)?|@jis3r\/icons(?:\/icons)?)$/.test(name)
	);
	assert.deepEqual(barrels, []);
});

test('@kneadui/core/drawer reaches the drag helper and its Spring, and no engine', () => {
	const { files, bare } = walk(path.join(lib, 'parts/drawer.ts'));
	assert.ok(files.has(path.join(lib, 'motion/drag.svelte.ts')), 'the walk reaches the drag helper');
	assert.ok(bare.has('svelte/motion'), 'the drag helper springs with svelte/motion');
});

test('the walk catches the motion engines', () => {
	// The motion module's own entry reaches the engines through its sub-path files.
	assert.ok(engineReach(path.join(lib, 'motion/animate.ts')).includes('imports motion'));
	assert.ok(
		engineReach(path.join(lib, 'motion/number-flow.ts')).includes(
			'reaches motion/NumberFlow.svelte'
		)
	);
});

test('bits-ui is a required peer', () => {
	assert.ok(pkg.peerDependencies['bits-ui'], 'bits-ui is a peer');
	assert.equal(pkg.peerDependenciesMeta?.['bits-ui']?.optional, undefined);
});
