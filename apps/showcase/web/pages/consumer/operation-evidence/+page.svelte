<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		ThemeProvider,
		Meter as RootMeter,
		ResultReceipt as RootReceipt,
		TaskSteps as RootSteps,
		ActionNotice as RootNotice,
		type MotionPreference
	} from '@kneadui/core';
	import { Button } from '@kneadui/core/button';
	import { Meter } from '@kneadui/core/meter';
	import {
		ResultReceipt,
		type ReceiptInput,
		type ReceiptOutcome,
		type ReceiptReport
	} from '@kneadui/core/result-receipt';
	import { TaskSteps, type OperationStep } from '@kneadui/core/task-steps';
	import { ActionNotice } from '@kneadui/core/action-notice';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	const motion: MotionPreference =
		params.get('motion') === 'none'
			? 'none'
			: params.get('motion') === 'reduced'
				? 'reduced'
				: 'system';
	let ready = $state(false);
	let value = $state<number | undefined>(undefined);
	let max = $state(4);
	let readout = $state<string | undefined>('Awaiting confirmation');
	let outcome = $state.raw<ReceiptOutcome>('pending');
	let report = $state.raw<ReceiptReport | undefined>(undefined);
	let hideLabel = $state(false);
	let evidence = $state<string | undefined>('Prior observation, not current verification');
	let disabled = $state(true);
	let intents = $state(0);
	let steps = $state.raw<readonly OperationStep[]>([
		{ id: 'plan', label: 'Plan shot', state: 'done' },
		{ id: 'review', label: 'Review prompt', state: 'current' },
		{ id: 'accept', label: 'Accept ending', state: 'upcoming' }
	]);
	const legacy = [
		'pending',
		'accepted',
		'verified',
		'unknown',
		'needs_review',
		'rejected'
	] as const;

	function progress(next: number | undefined, total = 4, text?: string) {
		value = next;
		max = total;
		readout = text;
	}
	function allSteps() {
		steps = steps.map((step) => ({ ...step, state: 'done' }));
	}
	function stepState(state: 'held' | 'failed' | 'cancelled') {
		steps = steps.map((step) =>
			step.id === 'review' ? { ...step, state, detail: 'Review has not been approved.' } : step
		);
	}
	function result(next: ReceiptInput, verification?: string) {
		if (typeof next !== 'string' || next === 'held' || next === 'failed' || next === 'cancelled') {
			report = next;
			outcome = 'pending';
		} else {
			outcome = next;
			report = undefined;
		}
		evidence = verification;
	}
	onMount(() => {
		ready = true;
	});
</script>

<svelte:head><title>Operation evidence — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Operation evidence</h1>
	<p data-testid="same-parts">
		Same parts: {Meter === RootMeter &&
			ResultReceipt === RootReceipt &&
			TaskSteps === RootSteps &&
			ActionNotice === RootNotice}
	</p>
	<ThemeProvider {mode} {motion}>
		<div class="frame">
			<section aria-label="Creative operation">
				<Meter
					label="Observed execution stages"
					kind="progress"
					{value}
					{max}
					valueText={readout}
					{hideLabel}
					description="Native steps, not whole-run confirmation"
				/>
				<TaskSteps steps={[]} operationSteps={steps} label="Observed workflow stages" />
				<ResultReceipt
					{outcome}
					{report}
					summary="Render request"
					operationLabel="run-42"
					verification={evidence}
					compact={false}
				/>
				<ActionNotice
					title="Review required"
					description="Check the existing operation before sending a new intent."
					tone="warning"
				>
					{#snippet actions()}<Button {disabled} onclick={() => intents++}>Inspect evidence</Button
						>{/snippet}
				</ActionNotice>
				<p data-testid="intent-count">Intents: {intents}</p>
			</section>
			<section aria-label="Fixture controls" class="controls">
				<button onclick={() => progress(undefined, 4, 'Awaiting confirmation')}>Unknown</button>
				<button onclick={() => progress(NaN)}>Invalid value</button>
				<button onclick={() => progress(1, 0)}>Invalid range</button>
				<button onclick={() => progress(-1)}>Negative progress</button>
				<button onclick={() => progress(5)}>Beyond maximum</button>
				<button onclick={() => progress(29, 100)}>Twenty nine percent</button>
				<button onclick={() => progress(2, 3)}>Two thirds</button>
				<button
					onclick={() => {
						hideLabel = true;
						progress(undefined, 4, 'AwaitingConfirmation'.repeat(12));
					}}>Hidden label unknown</button
				>
				<button onclick={() => progress(0)}>Zero stages</button>
				<button onclick={() => progress(3)}>Three stages</button>
				<button onclick={() => progress(1)}>One stage</button>
				<button onclick={() => progress(3.999)}>Almost complete</button>
				<button
					onclick={() => {
						progress(4, 4, '4 / 4 stages');
						allSteps();
					}}>All stages</button
				>
				<button
					onclick={() =>
						result({ status: 'pending', message: 'Awaiting adapter confirmation' }, 'Old evidence')}
					>Pending outcome</button
				>
				<button onclick={() => result('accepted', 'Old evidence')}>Accepted outcome</button>
				<button onclick={() => result({ status: 'confirmed', message: 'Worker reported complete' })}
					>Unverified confirmation</button
				>
				<button
					onclick={() =>
						result({
							status: 'confirmed',
							message: 'Worker confirmed',
							value: 'Artifact digest checked'
						})}>Verified confirmation</button
				>
				<button
					onclick={() =>
						result({ status: 'failed', reason: 'Worker disconnected' }, 'Old evidence')}
					>Failed outcome</button
				>
				<button
					onclick={() => {
						outcome = 'verified';
						evidence = 'Previous operation digest';
						report = { status: 'confirmed', message: 'New operation reported complete' };
					}}>Stale evidence</button
				>
				<button onclick={() => result({ status: 'failed', reason: 'Changed failure reason' })}
					>Change failure reason</button
				>
				<button onclick={() => result('held')}>Held outcome</button>
				<button onclick={() => result('cancelled')}>Cancelled outcome</button>
				<button onclick={() => stepState('held')}>Hold step</button>
				<button onclick={() => stepState('failed')}>Fail step</button>
				<button onclick={() => stepState('cancelled')}>Cancel step</button>
				<button onclick={() => (disabled = !disabled)}>Toggle action disabled</button>
				<button onclick={() => result({ status: 'failed', reason: 'VeryLongReason'.repeat(25) })}
					>Long failure</button
				>
			</section>
			<section aria-label="Legacy receipts">
				{#each legacy as state (state)}
					<ResultReceipt
						outcome={state}
						summary={state}
						verification={state === 'verified' ? 'Legacy evidence' : undefined}
					/>
				{/each}
				<ResultReceipt outcome="verified" summary="Missing legacy evidence" verification=" " />
			</section>
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 52rem;
			margin: auto;
			padding: 1rem;
		}
		.frame {
			display: grid;
			gap: var(--knead-space-4);
			background: var(--knead-surface-desk);
			color: var(--knead-text);
			padding: var(--knead-space-3);
		}
		section {
			display: grid;
			gap: var(--knead-space-3);
			min-inline-size: 0;
		}
		.controls {
			display: flex;
			flex-wrap: wrap;
			gap: var(--knead-space-2);
		}
		button {
			font: inherit;
		}
	}
</style>
