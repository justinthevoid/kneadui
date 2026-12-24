// A part's sub-path leaves the motion engines out of an app's bundle (AD-20): Vite builds a scratch
// entry that imports only that sub-path from the packaged core (run `bun run build` first, as the
// checks do), and its output holds no Motion and no NumberFlow, by module and by a string only
// each engine carries. Later parts add themselves to `parts`.
import assert from 'node:assert/strict';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	realpathSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';

const showcase = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratch = mkdtempSync(path.join(tmpdir(), 'knead-part-bundle-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

const core = path.resolve(showcase, '../../packages/core');

/** The newest modification time of any file under a folder. */
function newest(folder: string): number {
	let latest = 0;
	for (const entry of readdirSync(folder, { withFileTypes: true, recursive: true })) {
		if (!entry.isFile()) continue;
		latest = Math.max(latest, statSync(path.join(entry.parentPath, entry.name)).mtimeMs);
	}
	return latest;
}

/** Refuses to check a missing or stale build: `bun run test` doesn't rebuild core first. */
function assertFreshBuild(part: string) {
	const built = path.join(core, 'dist/parts', `${part}.js`);
	assert.ok(existsSync(built), `${built} is missing: run bun run build first.`);
	assert.ok(
		statSync(built).mtimeMs >= newest(path.join(core, 'src/lib')),
		`${built} is older than core's source: run bun run build first.`
	);
}

/** Each part's sub-path, the component an entry mounts and its props. */
const parts: readonly { part: string; mount: string; props: string }[] = [
	{ part: 'code-block', mount: 'CodeBlock', props: "{text:'example',label:'Code'}" },
	{ part: 'metadata-list', mount: 'MetadataList', props: '{rows:[]}' },
	{ part: 'meter', mount: 'Meter', props: "{label:'Observed',kind:'progress',value:4,max:4}" },
	{
		part: 'result-receipt',
		mount: 'ResultReceipt',
		props: "{summary:'Held',outcome:'pending',report:{status:'pending'}}"
	},
	{
		part: 'task-steps',
		mount: 'TaskSteps',
		props: "{steps:[],operationSteps:[{id:'a',label:'Review',state:'held'}]}"
	},
	{
		part: 'action-notice',
		mount: 'ActionNotice',
		props: "{title:'Review',description:'Awaiting confirmation'}"
	},
	{
		part: 'select',
		mount: 'Select',
		props:
			"{label:'Model',options:[{value:'one',label:'One'}],outcome:{status:'confirmed',value:'one'}}"
	},
	{
		part: 'switch',
		mount: 'Switch',
		props: "{label:'Notifications',outcome:{status:'confirmed',value:false}}"
	},
	{
		part: 'checkbox',
		mount: 'Checkbox',
		props: "{label:'Keep draft',outcome:{status:'confirmed',value:true}}"
	},
	{ part: 'sparkline', mount: 'Sparkline', props: "{points:[1,2,3],label:'History'}" },
	{ part: 'dialog', mount: 'Dialog', props: "{title:'Confirm',children:()=>{}}" },
	{ part: 'status-badge', mount: 'StatusBadge', props: "{label: 'Pending', state: 'pending'}" },
	{ part: 'toast', mount: 'Toast', props: '{ records: [], onDismiss: () => {} }' },
	{ part: 'live-activity', mount: 'LiveActivity', props: '{ records: [] }' },
	{ part: 'tooltip', mount: 'Tooltip', props: "{label:'Copy', text:'Copy the address'}" },
	{ part: 'toolbar', mount: 'Toolbar', props: "{label:'Preview', actions:[], action:()=>{}}" },
	{ part: 'number-input', mount: 'NumberInput', props: "{ label: 'Width' }" },
	{
		part: 'table',
		mount: 'Table',
		props:
			"{rows:[],columns:[{id:'name',label:'Name'}],rowKey: x=>x.id,cell:()=>{},caption:'Records'}"
	},
	{ part: 'skeleton', mount: 'Skeleton', props: '{}' },
	{
		part: 'empty-state',
		mount: 'EmptyState',
		props: "{title:'No records',description:'Nothing to display'}"
	},
	{ part: 'file-input', mount: 'FileInput', props: "{ label: 'Reference' }" },
	{ part: 'text-field', mount: 'TextField', props: "{ label: 'Search' }" },
	{ part: 'text-area', mount: 'TextArea', props: "{ label: 'Caption' }" },
	{ part: 'scroll-area', mount: 'ScrollArea', props: "{ label: 'History', children: () => {} }" },
	{ part: 'chip', mount: 'Chip', props: "{label: 'Filter'}" },
	{
		part: 'segmented-control',
		mount: 'SegmentedControl',
		props: "{label: 'Range', options: [{value: 'day', label: 'Day'}]}"
	},
	{
		part: 'radio-group',
		mount: 'RadioGroup',
		props: "{label: 'Choice', options: [{value: 'one', label: 'One'}]}"
	},
	{
		part: 'tabs',
		mount: 'Tabs',
		props: "{ label: 'Sections', tabs: [{id: 'first', label: 'First'}], panel: () => {} }"
	},
	{ part: 'disclosure', mount: 'Disclosure', props: "{ label: 'Details', children: () => {} }" },
	{ part: 'slider', mount: 'Slider', props: "{ label: 'Reveal', value: 40 }" },
	{ part: 'media-frame', mount: 'MediaFrame', props: '{ children: () => {} }' },
	{
		part: 'media-comparison',
		mount: 'MediaComparison',
		props: '{ reference: () => {}, candidate: () => {} }'
	},
	{
		part: 'widget-board',
		mount: 'WidgetBoard',
		props:
			"{ label: 'Home', widgets: [], defaults: { wide: { version: 1, formFactor: 'wide', order: [], preferredSizes: {}, hidden: [] }, narrow: { version: 1, formFactor: 'narrow', order: [], preferredSizes: {}, hidden: [] } }, widget: () => {}, onopen: () => {} }"
	},
	{ part: 'menu', mount: 'Menu', props: "{ label: 'More actions', children: () => {} }" },
	{
		part: 'drawer',
		mount: 'Drawer',
		props: "{ title: 'Filters', label: 'Open the drawer', children: () => {} }"
	}
];

/** What marks each engine in built code: its modules, and a string only its code carries. */
const engines = [
	{
		name: 'Motion',
		module: /\/node_modules\/(?:motion|motion-dom|motion-utils|framer-motion)\//,
		// A transition option only Motion reads (NumberFlow's own code has linear() easings too).
		marker: 'staggerChildren'
	},
	{
		name: 'NumberFlow',
		module: /\/node_modules\/(?:@number-flow\/[^/]+|number-flow)\//,
		// The custom element NumberFlow registers.
		marker: 'number-flow-'
	}
] as const;

let built = 0;

/** The scratch app's build: its code and the modules it took in. */
async function buildApp(entry: string) {
	const root = path.join(scratch, `app-${built++}`);
	mkdirSync(root, { recursive: true });
	writeFileSync(path.join(root, 'main.js'), entry);
	// Each link points at the package's real folder: Bun's own links are relative, so linking the
	// showcase's node_modules as a whole would break them.
	for (const name of ['svelte', 'bits-ui', '@kneadui/core']) {
		const link = path.join(root, 'node_modules', name);
		mkdirSync(path.dirname(link), { recursive: true });
		symlinkSync(realpathSync(path.join(showcase, 'node_modules', name)), link, 'junction');
	}
	const result = await build({
		root,
		configFile: false,
		logLevel: 'silent',
		plugins: [svelte()],
		build: {
			write: false,
			minify: true,
			rolldownOptions: { input: path.join(root, 'main.js') }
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

/** Which engines a build carries, by module or by marker. */
function enginesIn({ code, modules }: { code: string; modules: string[] }): string[] {
	return engines
		.filter(
			(engine) => modules.some((id) => engine.module.test(id)) || code.includes(engine.marker)
		)
		.map((engine) => engine.name);
}

/** An entry that imports only the part's sub-path and mounts it. */
const entryOf = ({ part, mount, props }: (typeof parts)[number]) => `import { mount } from 'svelte';
import { ${mount} } from '@kneadui/core/${part}';

mount(${mount}, { target: document.body, props: ${props} });
`;

for (const part of parts) {
	test(`an entry using only @kneadui/core/${part.part} carries no motion engine`, async () => {
		assertFreshBuild(part.part);
		const app = await buildApp(entryOf(part));
		assert.ok(
			app.modules.some((id) => id.includes(`/core/dist/components/${part.mount}.svelte`)),
			`the build took in the packaged ${part.mount}`
		);
		assert.deepEqual(enginesIn(app), []);
	});
}

test('the check sees each engine when an entry imports it', async () => {
	const app = await buildApp(`import { NumberFlow } from '@kneadui/core/motion/number-flow';
import { animate } from '@kneadui/core/motion/animate';

console.log(NumberFlow, animate);
`);
	for (const engine of engines) {
		assert.ok(
			app.modules.some((id) => engine.module.test(id)),
			`${engine.name}'s modules are seen`
		);
		assert.ok(app.code.includes(engine.marker), `${engine.name}'s marker is in its code`);
	}
	assert.deepEqual(
		enginesIn(app),
		engines.map((engine) => engine.name)
	);
});

test('Number-only subpath bundles NumberFlow, not Motion', async () => {
	assertFreshBuild('number');
	const app = await buildApp(
		entryOf({
			part: 'number',
			mount: 'Number',
			props: "{ outcome: { status: 'confirmed', value: 12 } }"
		})
	);
	assert.ok(app.modules.some((id) => id.includes('/core/dist/components/Number.svelte')));
	assert.deepEqual(enginesIn(app), ['NumberFlow']);
});

test('TrendCard-only subpath composes Number and Sparkline and bundles NumberFlow, not Motion', async () => {
	assertFreshBuild('trend-card');
	const app = await buildApp(
		entryOf({
			part: 'trend-card',
			mount: 'TrendCard',
			props: "{label:'Count',outcome:{status:'confirmed',value:12},points:[1,2]}"
		})
	);
	assert.ok(app.modules.some((id) => id.includes('/core/dist/components/Number.svelte')));
	assert.ok(app.modules.some((id) => id.includes('/core/dist/components/Sparkline.svelte')));
	assert.deepEqual(enginesIn(app), ['NumberFlow']);
});

test('legacy-only TrendCard consumer has the same bounded engine surface', async () => {
	assertFreshBuild('trend-card');
	const legacy = await buildApp(
		entryOf({
			part: 'trend-card',
			mount: 'TrendCard',
			props: "{label:'Average rating',value:'4.7 of 5',points:[3,4,4.7]}"
		})
	);
	assert.deepEqual(enginesIn(legacy), ['NumberFlow']);
	const kib = Buffer.byteLength(legacy.code, 'utf8') / 1024;
	console.log('Legacy TrendCard JS bundle: ' + kib.toFixed(1) + ' KiB');
	assert.ok(kib < 512, 'legacy TrendCard does not exceed a generous 512 KiB standalone JS bound');
});
