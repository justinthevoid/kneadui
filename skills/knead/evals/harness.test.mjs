// What the Knead skill and its eval can be held to without calling an agent.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'bun:test';
import { currentIndex, indexFile, skillIndex } from '../../../scripts/knead-skill-index.mjs';
import { readEvent } from './events.mjs';
import { judge } from './judge.mjs';
import { repos } from './repos.mjs';

const at = (file) => new URL(file, import.meta.url);
const read = (file) => readFileSync(at(file), 'utf8').replaceAll('\r\n', '\n');
const surface = JSON.parse(read('../../../packages/core/public-surface.json'));
const theme = JSON.parse(read('../../../packages/theme-knead/public-surface.json'));
const prompts = JSON.parse(read('./prompts.json'));
const results = JSON.parse(read('./results.json'));
const skill = read('../SKILL.md');
const front = (key) => skill.match(new RegExp(`^${key}: (.+)$`, 'm'))[1];
const written = readdirSync(at('../references/'))
	.filter((file) => file !== 'index.md')
	.map((file) => [`references/${file}`, read(`../references/${file}`)]);
const texts = [['SKILL.md', skill], ...written];
const known = new Set([
	...Object.keys(surface.props),
	...Object.keys(surface.templates.props),
	...surface.templates.exports,
	...surface.exports
]);

test('the index is the one core’s public surface makes', () => {
	assert.equal(
		readFileSync(indexFile, 'utf8').replaceAll('\r\n', '\n'),
		currentIndex(),
		'Run bun run --cwd packages/core surface.'
	);
	for (const name of [...Object.keys(surface.props), ...Object.keys(surface.templates.props)])
		assert.ok(existsSync(at(`../../../packages/core/src/lib/components/${name}.svelte`)), name);
});

test('a new template shows up in the index by itself, with a recipe once one is written', () => {
	const next = structuredClone(surface);
	next.templates.exports.push('Inbox', 'InboxProps');
	next.templates.props.Inbox = ['messages'];
	assert.match(
		skillIndex(next, () => undefined),
		/### Inbox\n\n- Start here: its types, `Inbox\.svelte\.d\.ts`\n- Props: `messages`\n- Also exported: `InboxProps`/
	);
	assert.match(
		skillIndex(next, (name) => (name === 'Inbox' ? 'inbox.md' : undefined)),
		/\[the Inbox recipe\]\(inbox\.md\)/
	);
});

test('the index names pages by path until anyone can open the docs site, then links them', () => {
	const recipe = () => undefined;
	const docs = {
		components: { Button: '/parts/button/', Dashboard: '/templates/dashboard/' },
		guides: [{ title: 'Install Knead', description: 'Add it.', path: '/guides/install/' }]
	};
	const waiting = skillIndex(surface, recipe, docs, '');
	assert.match(waiting, /docs site isn't published yet/);
	assert.match(waiting, /^- \*\*Button\*\* \(`\/parts\/button\/`\): /m);
	assert.match(waiting, /^- Page: `\/templates\/dashboard\/`$/m);
	assert.match(waiting, /^- Install Knead \(`\/guides\/install\/`\): Add it\.$/m);
	assert.doesNotMatch(waiting, /https?:|localhost|\]\(/);

	const live = skillIndex(surface, recipe, docs, 'https://docs.example.com');
	assert.doesNotMatch(live, /published yet/);
	assert.match(live, /^- \*\*\[Button\]\(https:\/\/docs\.example\.com\/parts\/button\/\)\*\*: /m);
	assert.match(live, /^- Page: https:\/\/docs\.example\.com\/templates\/dashboard\/$/m);
	assert.match(live, /^- \[Install Knead\]\(https:\/\/docs\.example\.com\/guides\/install\/\): /m);
	// The address changes the links and that one sentence, never the names.
	const names = (text) => text.match(/(?<=: |, |`)[a-z][\w-]*(?=,|`|$)/gm);
	assert.deepEqual(names(live.split('## Tokens')[1]), names(waiting.split('## Tokens')[1]));
});

test('the skill names only parts, entries and tokens that exist', () => {
	for (const [file, text] of texts) {
		for (const [, scope, entry] of text.matchAll(
			/@kneadui\/(core|theme-knead|host)(?:\/([\w.-]+))?/g
		))
			if (scope === 'core' && entry)
				assert.ok(surface.subpaths.includes(`./${entry}`), `${file}: ${entry}`);
		for (const [name] of text.matchAll(/--knead-[a-z][\w-]*[a-z\d]/g))
			assert.ok(surface.tokens.includes(name) || theme.tokens?.includes(name), `${file}: ${name}`);
	}
	const table = skill.slice(skill.indexOf('## Swap these'));
	for (const row of table.split('\n').filter((line) => /^\| (?!---|In your)/.test(line)))
		for (const [, name] of row.split('|')[2].matchAll(/`(\w+)`/g)) assert.ok(known.has(name), name);
});

test('the skill works when it is installed on its own', () => {
	for (const [file, text] of [...texts, ['references/index.md', read('../references/index.md')]])
		for (const [, link] of text.matchAll(/\]\(([^)#]+)[^)]*\)/g)) {
			if (/^https?:/.test(link)) continue;
			const target = new URL(link, at(`../${file}`));
			assert.ok(target.href.startsWith(at('../').href), `${file} leaves the skill: ${link}`);
			assert.ok(existsSync(target), `${file}: ${link}`);
		}
});

test('each recipe’s code is the docs page’s live example', () => {
	for (const [recipe, example] of [
		['dashboard', 'DashboardExample'],
		['review-desk', 'ReviewDeskExample']
	]) {
		const [, code] = read(`../references/${recipe}.md`).match(/```svelte\n([\s\S]*?)```/);
		assert.equal(code, read(`../../../apps/docs/src/components/${example}.svelte`));
	}
});

test('an agent can find the skill: a legal name, and a description that is shown whole', () => {
	assert.match(front('name'), /^(?=.{1,64}$)[a-z\d]+(-[a-z\d]+)*$/);
	assert.ok(front('description').length <= 1024);
});

test('no prompt or starting repo gives the answer away', () => {
	const cue = new RegExp(`knead|template|skill|${Object.keys(surface.templates.props).join('|')}`);
	for (const { id, prompt } of [...prompts.trigger, ...prompts.screens])
		assert.doesNotMatch(prompt, cue, id);
	for (const name of ['empty', 'svelte', 'react'])
		assert.doesNotMatch(JSON.stringify(repos[name]), /knead/i);
	const ids = [...prompts.trigger, ...prompts.screens].map(({ id }) => id);
	assert.equal(new Set(ids).size, ids.length);
	for (const set of ['tuned', 'held-back'])
		for (const expect of [true, false])
			assert.ok(prompts.trigger.some((one) => one.set === set && one.expect === expect));
});

const state = () => ({ skill: false, edited: false, steps: 0, files: [] });

test('a run counts as triggered only when the agent loads this skill', () => {
	const claude = state();
	const use = (name, input) =>
		JSON.stringify({
			type: 'assistant',
			message: { content: [{ type: 'tool_use', name, input }] }
		});
	readEvent('claude', 'x-ui', use('Skill', { skill: 'other' }), claude);
	readEvent('claude', 'x-ui', use('Read', { file_path: 'src/App.svelte' }), claude);
	readEvent('claude', 'x-ui', 'not json', claude);
	assert.deepEqual([claude.skill, claude.edited], [false, false]);
	readEvent('claude', 'x-ui', use('Edit', { file_path: 'src/App.svelte' }), claude);
	readEvent('claude', 'x-ui', use('Skill', { skill: 'x-ui' }), claude);
	assert.deepEqual([claude.skill, claude.edited], [true, true]);

	const codex = state();
	const command = (text) =>
		JSON.stringify({ type: 'item.started', item: { type: 'command_execution', command: text } });
	readEvent('codex', 'x-ui', command('rg --files .agents/skills'), codex);
	assert.equal(codex.skill, false);
	readEvent('codex', 'x-ui', command('Get-Content .agents\\skills\\x-ui\\SKILL.md'), codex);
	assert.equal(codex.skill, true);
	readEvent('codex', 'x-ui', JSON.stringify({ type: 'error', message: 'usage limit' }), codex);
	assert.equal(codex.limit, true);
});

test('the judge passes the docs example and catches a hand-written screen', () => {
	const good = judge(
		{ 'src/App.svelte': read('../../../apps/docs/src/components/DashboardExample.svelte') },
		'Dashboard'
	);
	assert.equal(good.template, true);
	assert.deepEqual([good.handmade, good.colours, good.sizes, good.retuned], [[], [], [], []]);
	const bad = judge(
		{
			'src/App.svelte':
				'<div class="card"><button>More</button><span class="status">Late</span></div>\n<style>\n\t.card { color: #333; padding: 12px; --knead-text: var(--ink); }\n</style>'
		},
		'Dashboard'
	);
	assert.equal(bad.template, false);
	assert.equal(bad.handmade.length, 3);
	assert.equal(bad.colours.length, 1);
	assert.equal(bad.sizes.length, 1);
	assert.deepEqual(bad.retuned, ['src/App.svelte: --knead-text']);
	// Naming the template isn't using it.
	const named = "<script>import { Dashboard } from '@kneadui/core/templates';</script><p>Hi</p>";
	assert.equal(judge({ 'src/App.svelte': named }, 'Dashboard').template, false);
});

test('the recorded results cover every prompt and hold nothing private', () => {
	const last = results.trigger.filter(({ name }) => name === front('name'));
	for (const agent of ['claude', 'codex']) {
		for (const { id } of prompts.trigger)
			assert.ok(
				last.some((run) => run.agent === agent && run.id === id),
				`${agent} ${id} has no run with the skill's present name`
			);
		for (const { id } of prompts.screens)
			for (const arm of ['with', 'without'])
				assert.ok(
					results.screens.some((run) => run.agent === agent && run.arm === arm && run.id === id),
					`${agent} ${arm} ${id}`
				);
	}
	assert.doesNotMatch(
		JSON.stringify(results),
		/[A-Z]:[\\/]|\/Users\/|\/home\/|@[\w-]+\.\w|Bearer|\bsk-/
	);
});
