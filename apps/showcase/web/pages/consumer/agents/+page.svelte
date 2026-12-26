<script lang="ts">
	import { onMount } from 'svelte';
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	import {
		ThemeProvider,
		Button,
		Disclosure,
		TaskPanel,
		TaskSteps,
		StatusBadge,
		TaskComposer,
		ContextSources,
		ActionNotice
	} from '@kneadui/core';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	let brief = $state(''),
		prepared = $state(''),
		phase = $state<'idle' | 'prepared' | 'working' | 'completed' | 'unknown'>('idle'),
		dark = $state(false),
		selected = $state<string[]>(['brief']);
	const sources = [
		{ id: 'brief', title: 'Collection launch brief', detail: 'Saved brief · revision 2' },
		{ id: 'reference', title: 'Quiet light study', detail: 'Reference caption · revision 1' }
	];
	const labels = {
		idle: 'Ready for a brief',
		prepared: 'Ready to send',
		working: 'Working',
		completed: 'Ready for review',
		unknown: 'Outcome unknown'
	};
</script>

<svelte:head><title>Agent components — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Give the work a clear next step.</h1>
	<p>
		Interactive component example with fictional work. Buttons below simulate adapter observations;
		no agent or service runs.
	</p>
	<Button onclick={() => (dark = !dark)}>Toggle color mode</Button>
	<ThemeProvider mode={dark ? 'dark' : 'light'} motion="system"
		><div class="example">
			<TaskSteps
				steps={[
					{ id: 'brief', label: 'Brief', state: phase === 'idle' ? 'current' : 'done' },
					{
						id: 'draft',
						label: 'Draft',
						state:
							phase === 'idle'
								? 'upcoming'
								: ['prepared', 'working', 'unknown'].includes(phase)
									? 'current'
									: 'done'
					},
					{
						id: 'review',
						label: 'Review & revise',
						state: phase === 'completed' ? 'current' : 'upcoming'
					}
				]}
			/>
			<TaskPanel
				title="Collection introduction"
				description="A short introduction for a fictional print collection."
				eyebrow="Agent task"
			>
				{#snippet status()}<StatusBadge
						label={labels[phase]}
						tone={phase === 'working'
							? 'working'
							: phase === 'unknown'
								? 'warning'
								: phase === 'completed'
									? 'success'
									: 'neutral'}
					/>{/snippet}
				{#if phase === 'idle'}<TaskComposer
						value={brief}
						oninput={(value) => (brief = value)}
						onsubmit={() => {
							prepared = brief;
							phase = 'prepared';
						}}
						canSubmit={!!brief.trim() && !!selected.length}
						hint="Preparation keeps the brief here for review. Sending is a separate action."
					>
						<Disclosure label={`Choose context · ${selected.length} selected`} open
							><ContextSources
								{sources}
								{selected}
								onselect={(id, checked) =>
									(selected = checked
										? [...selected, id]
										: selected.filter((value) => value !== id))}
							/></Disclosure
						>
					</TaskComposer>
				{:else}<p class="draft">{prepared}</p>
					{#if phase === 'prepared'}<Button variant="primary" onclick={() => (phase = 'working')}
							>Send fixture task</Button
						>{:else if phase === 'working'}<ActionNotice
							title="Waiting for an observation"
							description="The component shows the phase supplied by its adapter. It does not invent progress."
						/>{:else if phase === 'completed'}<p class="draft">
							Morning light, made to stay. A considered collection of prints for the places you
							return to.
						</p>
						<Button
							onclick={() => {
								phase = 'idle';
								brief = 'Make the introduction more concrete and less promotional.';
							}}>Write revision brief</Button
						>{:else}<ActionNotice
							tone="warning"
							title="Check the original task"
							description="Sending again could duplicate work. The adapter must recover the original outcome."
						/>{/if}{/if}
				<Disclosure label="Simulate adapter observations"
					><div class="controls">
						<Button
							onclick={() => (phase = 'completed')}
							disabled={phase !== 'working' && phase !== 'unknown'}>Confirm completed</Button
						><Button onclick={() => (phase = 'unknown')} disabled={phase !== 'working'}
							>Lose connection</Button
						><Button onclick={() => (phase = 'idle')}>New local brief</Button>
					</div></Disclosure
				>
			</TaskPanel>
		</div></ThemeProvider
	>
</main>

<style>
	main {
		max-width: 55rem;
		margin: 2rem auto;
		padding: 1rem;
		font-family: system-ui;
		line-height: 1.6;
	}
	h1 {
		font-size: clamp(2rem, 5vw, 3rem);
		line-height: 1.12;
		letter-spacing: -0.04em;
	}
	main > p {
		max-width: 62ch;
	}
	.example {
		padding: clamp(1rem, 4vw, 2rem);
		background: var(--knead-surface-desk);
		display: grid;
		gap: 1.5rem;
		border-radius: 1rem;
		margin-top: 1rem;
	}
	.draft {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		line-height: 1.8;
	}
	.controls {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
</style>
