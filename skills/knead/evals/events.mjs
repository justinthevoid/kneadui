// Reads one line of an agent's JSON event stream into the run's state.

const loads = (name, text) =>
	new RegExp(`skills[\\\\/]+${name}[\\\\/]+SKILL\\.md`, 'i').test(text ?? '');

/**
 * @param {'claude' | 'codex'} agent
 * @param {string} name The skill's name, which is also its folder's.
 * @param {string} line
 * @param {{ skill: boolean; edited: boolean; steps: number; files: string[]; limit?: boolean }} state
 */
export function readEvent(agent, name, line, state) {
	let event;
	try {
		event = JSON.parse(line);
	} catch {
		return;
	}
	const read = (text) => {
		if (loads(name, text)) state.skill = true;
		for (const [, file] of String(text ?? '').matchAll(
			/(references[\\/]+[\w-]+\.md|[\w-]+\.svelte\.d\.ts)/g
		)) {
			const plain = file.replaceAll('\\', '/').replace(/\/+/g, '/');
			if (!state.files.includes(plain)) state.files.push(plain);
		}
	};
	if (agent === 'claude') {
		if (
			event.type === 'rate_limit_event'
				? event.rate_limit_info?.status === 'rejected'
				: event.type === 'result' && event.is_error && /limit/i.test(event.result)
		)
			state.limit = true;
		if (event.type !== 'assistant') return;
		for (const part of event.message?.content ?? []) {
			if (part.type !== 'tool_use') continue;
			state.steps++;
			if (part.name === 'Skill' && part.input?.skill === name) state.skill = true;
			else if (part.name === 'Edit' || part.name === 'Write') state.edited = true;
			else read(part.input?.file_path ?? part.input?.command);
		}
		return;
	}
	if (/^(turn\.failed|error)$/.test(event.type) && /usage limit|rate limit/i.test(line))
		state.limit = true;
	const item = event.item;
	if (!item || event.type === 'item.updated') return;
	if (event.type === 'item.started') state.steps++;
	if (item.type === 'file_change') state.edited = true;
	if (item.type === 'command_execution') read(item.command);
}
