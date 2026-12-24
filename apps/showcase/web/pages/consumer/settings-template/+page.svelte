<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Button } from '@kneadui/core/button';
	import { Checkbox } from '@kneadui/core/checkbox';
	import { createKneadHost, setKneadHost } from '@kneadui/core/host';
	import { RadioGroup } from '@kneadui/core/radio-group';
	import { Select } from '@kneadui/core/select';
	import { StatusBadge } from '@kneadui/core/status-badge';
	import { Switch } from '@kneadui/core/switch';
	import { Settings } from '@kneadui/core/templates';
	import { TextField } from '@kneadui/core/text-field';
	import { ThemeProvider, type Outcome } from '@kneadui/core';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const widths = { desktop: 960, inline: 540, phone: 320 } as const;
	const allocation = params.get('allocation');
	const initialWidth =
		allocation === 'inline' || allocation === 'phone' ? widths[allocation] : widths.desktop;
	const direction = params.get('dir') === 'rtl' ? 'rtl' : 'ltr';
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	const host = createKneadHost({
		report: () => ({ bottomInset: 24 }),
		capabilities: () => ({ floatingPanels: false })
	});
	setKneadHost(host.port);

	const formats = [
		{ value: 'plain', label: 'Plain text' },
		{ value: 'rich', label: 'Rich text' }
	];
	const intervals = [
		{ value: 'daily', label: 'Daily' },
		{ value: 'weekly', label: 'Weekly' }
	];

	let ready = $state(false);
	let width = $state(initialWidth);
	let rejectNext = $state(false);
	let draftName = $state('Morgan');
	let displayName = $state<Outcome<string>>({ status: 'confirmed', value: 'Morgan' });
	let exportFormat = $state<Outcome<string>>({ status: 'confirmed', value: 'plain' });
	let reminders = $state<Outcome<boolean>>({ status: 'confirmed', value: false });
	let includeSummary = $state<Outcome<boolean | 'mixed'>>({ status: 'confirmed', value: false });
	let interval = $state<Outcome<string>>({ status: 'confirmed', value: 'daily' });
	const timers = new Set<ReturnType<typeof setTimeout>>();

	function confirmed<T>(outcome: Outcome<T>): T | undefined {
		return outcome.status === 'confirmed' ? outcome.value : outcome.previous;
	}

	function request<T extends string | boolean>(
		current: Outcome<T>,
		proposed: T,
		update: (outcome: Outcome<T>) => void
	) {
		const previous = confirmed(current);
		if (current.status === 'pending' || proposed === previous) return;
		const reject = rejectNext;
		rejectNext = false;
		update({ status: 'pending', previous, proposed, message: 'Waiting for the fixture owner' });
		const timer = setTimeout(() => {
			timers.delete(timer);
			update(
				reject
					? { status: 'failed', previous, reason: 'Fixture owner declined the change' }
					: ({
							status: 'confirmed',
							value: proposed,
							message: 'Fixture owner confirmed'
						} as Outcome<T>)
			);
		}, 1200);
		timers.add(timer);
	}

	onMount(() => {
		ready = true;
		return () => {
			for (const timer of timers) clearTimeout(timer);
			host.close();
		};
	});
</script>

<svelte:head><title>Settings template — Knead UI</title></svelte:head>

{#snippet feedback(outcome: Outcome<string>, label: string)}
	{@const previous = confirmed(outcome)}
	<div role="status" aria-atomic="true">
		<StatusBadge
			tone={outcome.status === 'pending'
				? 'working'
				: outcome.status === 'failed'
					? 'error'
					: 'success'}
			label={outcome.status === 'pending'
				? `${label} pending · Last confirmed: ${previous}`
				: outcome.status === 'failed'
					? `${label} failed: ${outcome.reason} · Last confirmed: ${previous}`
					: `${label} confirmed: ${outcome.value}`}
		/>
	</div>
{/snippet}

{#snippet profileRows()}
	<form
		class="name-row"
		onsubmit={(event) => {
			event.preventDefault();
			request(displayName, draftName, (next) => (displayName = next));
		}}
	>
		<TextField
			label="Display name"
			bind:value={draftName}
			readonly={displayName.status === 'pending'}
			required
		/>
		{@render feedback(displayName, 'Display name')}
		<Button type="submit" aria-disabled={displayName.status === 'pending' || undefined}
			>Request name change</Button
		>
	</form>
	<Select
		label="Export format"
		options={formats}
		outcome={exportFormat}
		onchange={(next) => request(exportFormat, next, (result) => (exportFormat = result))}
	/>
{/snippet}

{#snippet messageRows()}
	<Switch
		label="Reminders"
		outcome={reminders}
		onchange={(next) => request(reminders, next, (result) => (reminders = result))}
	/>
	<Checkbox
		label="Attach a summary to the reminder"
		outcome={includeSummary}
		onchange={(next) => request(includeSummary, next, (result) => (includeSummary = result))}
	/>
	<div class="choice-row" aria-busy={interval.status === 'pending' || undefined}>
		<RadioGroup
			label="Delivery interval"
			options={intervals}
			bind:value={
				() => confirmed(interval),
				(next) => {
					if (next !== undefined) request(interval, next, (result) => (interval = result));
				}
			}
		/>
	</div>
	{@render feedback(interval, 'Delivery interval')}
{/snippet}

<main data-ready={ready} dir={direction}>
	<ThemeProvider {mode} motion="none" desk>
		<div class="fixture">
			<div class="fixture-tools" aria-label="Synthetic fixture" role="group">
				{#each Object.entries(widths) as [label, size] (label)}
					<Button size="sm" aria-pressed={width === size} onclick={() => (width = size)}
						>{label}</Button
					>
				{/each}
				<Button size="sm" aria-pressed={rejectNext} onclick={() => (rejectNext = !rejectNext)}
					>Reject next request</Button
				>
			</div>
			<div class="allocation" data-testid="allocation" style:inline-size={`${width}px`}>
				<Settings
					reserveBottomInset={params.get('inset') !== 'off'}
					sections={[
						{
							id: 'profile',
							label: 'Profile',
							description: 'Name and export preferences for this workspace.',
							rows: profileRows
						},
						{
							id: 'messages',
							label: 'Messages',
							description: 'Choose which reminders to receive.',
							rows: messageRows
						}
					]}
				>
					{#snippet header()}<h1>Workspace settings</h1>{/snippet}
					{#snippet navigation()}
						<nav aria-label="Settings sections">
							<a href="#profile">Profile</a>
							<a href="#messages">Messages</a>
						</nav>
					{/snippet}
				</Settings>
			</div>
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.fixture {
			padding: var(--knead-space-4, 1rem);
		}
		.fixture-tools,
		nav {
			display: flex;
			flex-wrap: wrap;
			gap: var(--knead-space-3, 0.75rem);
		}
		.allocation {
			max-inline-size: 100%;
			margin-block-start: var(--knead-space-6, 1.5rem);
		}
		.name-row {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			justify-items: start;
			gap: var(--knead-space-2, 0.5rem);
		}
		.name-row > :global([data-knead='text-field']) {
			justify-self: stretch;
		}
		.choice-row {
			min-inline-size: 0;
		}
		a {
			color: var(--knead-text, inherit);
		}
		h1 {
			margin: 0;
			font-size: var(--knead-type-title-size, 1.5rem);
		}
	}
</style>
