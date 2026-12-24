// An app that draws one Lucide icon through @kneadui/core/icon ships that icon only (AD-20): Vite
// builds a scratch entry against the packaged core (run `bun run build` first, as the checks do),
// and its output holds bell's drawing, no other Lucide icon and nothing from Moving Icons.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';

const showcase = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratch = mkdtempSync(path.join(tmpdir(), 'knead-icon-bundle-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

/** The scratch app's build: one chunk's code and the modules it took in. */
async function buildApp(entry: string) {
	writeFileSync(path.join(scratch, 'main.js'), entry);
	// The scratch app resolves its packages to the showcase's. Each link points at the package's
	// real folder: Bun's own links are relative, so linking the showcase's node_modules as a whole
	// would break them.
	for (const name of ['svelte', '@kneadui/core', '@lucide/svelte']) {
		const link = path.join(scratch, 'node_modules', name);
		mkdirSync(path.dirname(link), { recursive: true });
		symlinkSync(realpathSync(path.join(showcase, 'node_modules', name)), link, 'junction');
	}
	const result = await build({
		root: scratch,
		configFile: false,
		logLevel: 'silent',
		plugins: [svelte()],
		build: {
			write: false,
			minify: true,
			rolldownOptions: { input: path.join(scratch, 'main.js') }
		}
	});
	const outputs = (Array.isArray(result) ? result : [result]).flatMap((item) =>
		'output' in item ? item.output : []
	);
	const chunks = outputs.filter((item) => item.type === 'chunk');
	return {
		code: chunks.map((chunk) => chunk.code).join('\n'),
		modules: chunks.flatMap((chunk) => chunk.moduleIds).map((id) => id.replaceAll('\\', '/'))
	};
}

test('an entry using @kneadui/core/icon with one Lucide icon holds that icon only', async () => {
	const { code, modules } = await buildApp(`import { mount } from 'svelte';
import { Icon } from '@kneadui/core/icon';
import Bell from '@lucide/svelte/icons/bell';

mount(Icon, { target: document.body, props: { icon: Bell, label: 'Alerts' } });
`);
	assert.ok(
		modules.some((id) => id.includes('/core/dist/components/Icon.svelte')),
		'the build took in the packaged Icon'
	);
	// Bell's own drawing is there.
	assert.ok(code.includes('M10.268 21a2 2 0 0 0 3.464 0'), "bell's clapper path");
	// One Lucide icon record, bell's: x, plus or any other icon would add its own.
	const names = [...code.matchAll(/name:\s*(["'`])([a-z0-9-]+)\1\s*,\s*size:\s*24/g)].map(
		(match) => match[2]
	);
	assert.deepEqual(names, ['bell']);
	for (const path of ['M18 6 6 18', 'M5 12h14', 'm6 9 6 6 6-6']) {
		assert.ok(!code.includes(path), `no other icon's path (${path})`);
	}
	const lucideIcons = modules.filter((id) =>
		/@lucide\/svelte\/dist\/icons\/[^/?]+\.svelte$/.test(id)
	);
	assert.deepEqual(
		lucideIcons.map((id) => id.replace(/^.*\/dist\/icons\//, '')),
		['bell.svelte']
	);
	assert.deepEqual(
		modules.filter((id) => id.includes('@jis3r')),
		[],
		'nothing from Moving Icons'
	);
	assert.ok(!/clapperMove|bellRing/.test(code), "no Moving Icons' keyframes");
});
