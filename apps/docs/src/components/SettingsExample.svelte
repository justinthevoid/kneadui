<script lang="ts">
	import type { Outcome } from '@kneadui/core';
	import { Select } from '@kneadui/core/select';
	import { Switch } from '@kneadui/core/switch';
	import { Settings } from '@kneadui/core/templates';

	const papers = [
		{ value: 'matte', label: 'Matte' },
		{ value: 'gloss', label: 'Gloss' }
	];
	let paper = $state.raw<Outcome<string>>({ status: 'confirmed', value: 'matte' });
	let reminders = $state.raw<Outcome<boolean>>({ status: 'confirmed', value: true });

	// Replace this with your save. Each field shows the old value until it answers.
	const save = () => new Promise((done) => setTimeout(done, 700));

	async function choosePaper(proposed: string) {
		const previous = paper.status === 'confirmed' ? paper.value : paper.previous;
		paper = { status: 'pending', previous, proposed };
		await save();
		paper = { status: 'confirmed', value: proposed };
	}
	async function setReminders(proposed: boolean) {
		reminders = { status: 'pending', previous: !proposed, proposed };
		await save();
		reminders = { status: 'confirmed', value: proposed };
	}
</script>

{#snippet printing()}
	<Select label="Paper" options={papers} outcome={paper} onchange={choosePaper} />
{/snippet}
{#snippet messages()}
	<Switch label="Email reminders" outcome={reminders} onchange={setReminders} />
{/snippet}

<Settings
	headingLevel={4}
	sections={[
		{ id: 'printing', label: 'Printing', description: 'Used for new orders.', rows: printing },
		{ id: 'messages', label: 'Messages', rows: messages }
	]}
>
	{#snippet header()}<h3>Press room settings</h3>{/snippet}
	{#snippet navigation()}
		<nav aria-label="Settings sections">
			<a href="#printing">Printing</a> <a href="#messages">Messages</a>
		</nav>
	{/snippet}
</Settings>
