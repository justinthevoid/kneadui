<script module lang="ts">
	export interface TaskStep {
		id: string;
		label: string;
		state: 'done' | 'current' | 'upcoming';
	}
	/** Additive creative display states; do not widen legacy exhaustive TaskStep consumers. */
	export interface OperationStep extends Omit<TaskStep, 'state'> {
		state: TaskStep['state'] | 'held' | 'failed' | 'cancelled';
		detail?: string;
	}
</script>

<script lang="ts">
	let {
		steps,
		operationSteps,
		label = 'Task progress'
	}: {
		steps: TaskStep[];
		/** Readonly extended states; when supplied this is the displayed list. */
		operationSteps?: readonly OperationStep[];
		label?: string;
	} = $props();
	const displayedSteps: readonly OperationStep[] = $derived(operationSteps ?? steps);
	const words: Record<OperationStep['state'], string> = {
		done: 'Complete',
		current: 'Current step',
		upcoming: 'Next',
		held: 'Held',
		failed: 'Failed',
		cancelled: 'Cancelled'
	};
</script>

<ol aria-label={label} data-knead="task-steps">
	{#each displayedSteps as step, index (step.id)}
		<li data-state={step.state} aria-current={step.state === 'current' ? 'step' : undefined}>
			<span class="number" aria-hidden="true">{step.state === 'done' ? '✓' : index + 1}</span>
			<span class="words">
				{step.label}
				<small>{words[step.state]}</small>
				{#if step.detail}<small dir="auto">{step.detail}</small>{/if}
			</span>
		</li>
	{/each}
</ol>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		ol {
			display: flex;
			flex-wrap: wrap;
			gap: 0.75rem 1.5rem;
			list-style: none;
			margin: 0;
			padding: 0;
			color: var(--knead-text, #292825);
			font-family: var(--knead-font-body, inherit);
		}
		li {
			display: flex;
			gap: 0.65rem;
			align-items: center;
			min-inline-size: 0;
			flex: 1 1 8rem;
			font-size: 0.875rem;
			font-weight: 650;
			line-height: 1.4;
			overflow-wrap: anywhere;
		}
		.number {
			display: grid;
			place-items: center;
			inline-size: 2rem;
			block-size: 2rem;
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: 50%;
			flex: none;
			font-size: 0.8rem;
		}
		.words {
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		[data-state='held'] .number {
			border-color: var(--knead-tone-warning-edge, currentColor);
		}
		[data-state='failed'] .number {
			border-color: var(--knead-tone-danger-edge, currentColor);
		}
		[data-state='cancelled'] .number {
			border-style: dashed;
		}
		small {
			display: block;
			font-size: 0.7rem;
			font-weight: 400;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			margin-block-start: 0.15rem;
		}
		[data-state='current'] .number {
			background: var(--knead-accent, #745845);
			color: var(--knead-on-accent, #fff);
			border-color: transparent;
		}
		[data-state='done'] .number {
			background: var(--knead-surface-muted, #eeebe4);
		}
	}
</style>
