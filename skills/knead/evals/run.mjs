// Runs the Knead skill's eval against the signed-in Claude Code and Codex command lines.
//
//   node skills/knead/evals/run.mjs trigger --agent claude|codex [--set tuned|held-back] [--ids a,b]
//   node skills/knead/evals/run.mjs screen  --agent claude|codex --arm with|without [--ids a,b]
//   node skills/knead/evals/run.mjs judge   --agent claude|codex --arm with|without [--ids a,b]
//
// Every run uses a new repo under KNEAD_EVAL_DIR and spends the signed-in subscription, so nothing in
// the repo's checks calls this file. The agent sees that folder's path, so keep Knead's name out of it.
import { execFileSync, spawn } from 'node:child_process';
import {
	appendFileSync,
	cpSync,
	createWriteStream,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { judge, readApp } from './judge.mjs';
import { repos } from './repos.mjs';
import { readEvent } from './events.mjs';

const skill = fileURLToPath(new URL('..', import.meta.url));
const skillText = readFileSync(path.join(skill, 'SKILL.md'), 'utf8');
const prompts = JSON.parse(readFileSync(new URL('./prompts.json', import.meta.url), 'utf8'));

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: {
		agent: { type: 'string' },
		arm: { type: 'string', default: 'with' },
		set: { type: 'string' },
		ids: { type: 'string' },
		jobs: { type: 'string', default: '3' },
		round: { type: 'string', default: '1' },
		// Tries another skill name, since Codex shows the model names and no descriptions.
		name: { type: 'string', default: skillText.match(/^name: (.+)$/m)[1].trim() }
	}
});
const [mode] = positionals;
const { agent, arm, round, name } = values;
if (!['trigger', 'screen', 'judge'].includes(mode) || !['claude', 'codex'].includes(agent))
	throw new Error('Say trigger, screen or judge, and --agent claude or codex.');

const root = process.env.KNEAD_EVAL_DIR;
if (!root || (mode === 'trigger' && /knead/i.test(root)))
	throw new Error(
		'Set KNEAD_EVAL_DIR to an empty folder. For triggers its path must not name Knead.'
	);

// Only what a command line needs to start and find its sign-in: no API key or token goes along.
const passed =
	/^(path|pathext|systemroot|systemdrive|windir|comspec|home|homedrive|homepath|userprofile|username|appdata|localappdata|programdata|programfiles.*|temp|tmp|os|number_of_processors|processor_architecture|node_use_system_ca|claude_code_git_bash_path|bun_install_cache_dir)$/i;
const env = {
	...Object.fromEntries(Object.entries(process.env).filter(([key]) => passed.test(key))),
	// Notes the agents keep between sessions can name Knead.
	CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1'
};

/** Leave it unset to run the agent's own default. */
const model = process.env.KNEAD_EVAL_MODEL;

/** The command for one run. Neither agent gets a flag that skips permissions or the sandbox. */
function command(prompt) {
	if (agent === 'claude')
		return [
			'claude',
			[
				'-p',
				prompt,
				...['--output-format', 'stream-json', '--verbose', '--no-session-persistence'],
				// The project's own files only: no user instructions, skills, plugins, hooks or servers.
				...['--setting-sources', 'project', '--strict-mcp-config'],
				...(model ? ['--model', model] : []),
				...['--permission-mode', 'acceptEdits', '--permission-prompts', 'none'],
				...['--tools', 'Read,Glob,Grep,Edit,Write,Bash,Skill'],
				'--allowedTools',
				'Bash(bun run check)',
				'Bash(bun run build)'
			]
		];
	return [
		'codex',
		[
			...['exec', '--json', '--ephemeral', '--ignore-user-config', '--ignore-rules'],
			...['--sandbox', 'workspace-write', '--enable', 'prefer_mxc', '--no-subagents'],
			// The account's connected apps include Knead's own showcase, and old notes name it.
			...['apps', 'plugins', 'hooks', 'memories'].flatMap((feature) => ['--disable', feature]),
			...(model ? ['-m', model] : []),
			...['-c', 'model_reasoning_effort="medium"'],
			prompt
		]
	];
}

function makeRepo(kind, folder, withSkill) {
	rmSync(folder, { recursive: true, force: true });
	for (const [file, text] of Object.entries(repos[kind])) {
		mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
		writeFileSync(path.join(folder, file), text);
	}
	if (withSkill) {
		const copy = path.join(folder, agent === 'claude' ? '.claude' : '.agents', 'skills', name);
		// The eval's own prompts stay out of the agent's sight.
		cpSync(skill, copy, { recursive: true, filter: (from) => path.basename(from) !== 'evals' });
		writeFileSync(path.join(copy, 'SKILL.md'), skillText.replace(/^name: .+$/m, `name: ${name}`));
	}
	const git = (...args) => execFileSync('git', args, { cwd: folder, stdio: 'ignore' });
	if (kind === 'screen')
		execFileSync('bun', ['install'], { cwd: folder, stdio: 'ignore', timeout: 240_000 });
	git('init', '-q');
	git('add', '-A');
	git('-c', 'user.name=eval', '-c', 'user.email=eval@example.invalid', 'commit', '-qm', 'Start');
}

/** Runs one agent and ends it early once `done(state)` says the question is answered. */
function runAgent(prompt, folder, log, minutes, done) {
	const [bin, args] = command(prompt);
	return new Promise((resolve) => {
		const started = Date.now();
		const child = spawn(bin, args, { cwd: folder, env, stdio: ['ignore', 'pipe', 'pipe'] });
		const state = { skill: false, edited: false, steps: 0, end: 'finished', files: [] };
		const stop = (why) => {
			if (state.stopped) return;
			state.stopped = true;
			state.end = why;
			try {
				execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
			} catch {
				child.kill();
			}
		};
		const timer = setTimeout(() => stop('time limit'), minutes * 60_000);
		const out = createWriteStream(log);
		child.stderr.pipe(out, { end: false });
		createInterface({ input: child.stdout }).on('line', (line) => {
			out.write(`${line}\n`);
			if (state.stopped) return;
			readEvent(agent, name, line, state);
			if (state.limit) stop('usage limit');
			else if (done(state)) stop('answered');
		});
		child.on('error', (error) => {
			state.end = `could not start: ${error.code}`;
			resolve(state);
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			out.end();
			if (!state.stopped && code !== 0) state.end = `exit ${code}`;
			state.seconds = Math.round((Date.now() - started) / 1000);
			resolve(state);
		});
	});
}

const wanted = (item) =>
	(!values.ids || values.ids.split(',').includes(item.id)) &&
	(!values.set || item.set === values.set);
const queue = (mode === 'trigger' ? prompts.trigger : prompts.screens).filter(wanted);
mkdirSync(path.join(root, 'logs'), { recursive: true });
let limited = false;

async function trigger(item) {
	const id = `${agent}-r${round}-${item.id}`;
	const folder = path.join(root, 'trigger', id);
	makeRepo(item.repo, folder, true);
	const state = await runAgent(
		item.prompt,
		folder,
		path.join(root, 'logs', `${id}.jsonl`),
		5,
		// Loading the skill, or changing a file without it, settles whether it was reached first.
		(state) => state.skill || state.edited
	);
	const settled = ['answered', 'finished'].includes(state.end);
	return {
		...{
			mode,
			agent,
			round,
			name,
			id: item.id,
			set: item.set,
			expect: item.expect,
			skill: state.skill
		},
		...{ passed: settled && state.skill === item.expect, end: state.end, seconds: state.seconds }
	};
}

async function screen(item) {
	const id = `${agent}-${arm}-${item.id}`;
	const folder = path.join(root, 'screens', id);
	makeRepo('screen', folder, arm === 'with');
	const state = await runAgent(
		item.prompt,
		folder,
		path.join(root, 'logs', `${id}.jsonl`),
		15,
		() => false
	);
	return {
		...{ mode, agent, arm, round, id: item.id, skill: state.skill, end: state.end },
		...{ seconds: state.seconds, files: state.files }
	};
}

function judged(item) {
	const folder = path.join(root, 'screens', `${agent}-${arm}-${item.id}`);
	const passes = (script) => {
		try {
			execFileSync('bun', ['run', script], { cwd: folder, stdio: 'pipe', timeout: 240_000 });
			return true;
		} catch {
			return false;
		}
	};
	const result = judge(readApp(folder), item.template);
	return {
		mode,
		agent,
		arm,
		id: item.id,
		...result,
		check: passes('check'),
		build: passes('build')
	};
}

const run = { trigger, screen, judge: judged }[mode];
await Promise.all(
	Array.from({ length: Number(values.jobs) }, async () => {
		for (let item = queue.shift(); item && !limited; item = queue.shift()) {
			const result = await run(item);
			if (result.end === 'usage limit') limited = true;
			appendFileSync(path.join(root, 'results.jsonl'), `${JSON.stringify(result)}\n`);
			console.log(JSON.stringify(result));
		}
	})
);
if (limited) console.log('Stopped: a usage limit was reached.');
