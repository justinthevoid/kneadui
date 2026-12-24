<script module lang="ts">
	export type {
		ReceiptOutcome,
		ReceiptState,
		ReceiptInput,
		ReceiptReport
	} from '../internal/receipt.js';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import StatusBadge from './StatusBadge.svelte';
	import { resolveReceipt, type ReceiptOutcome, type ReceiptReport } from '../internal/receipt.js';

	interface Props {
		outcome: ReceiptOutcome;
		/** Optional explicit report overrides the legacy outcome. Confirmed evidence travels in value. */
		report?: ReceiptReport;
		summary: string;
		/** Opaque application-owned reference, never a bearer token. */
		operationLabel?: string;
		/** Required before displaying the positive Verified state. */
		verification?: string | null;
		/** App-owned actions; the kit cannot retry, mutate or authorize operations. */
		actions?: Snippet;
		compact?: boolean;
		class?: string;
	}
	let {
		outcome,
		report,
		summary,
		operationLabel,
		verification = null,
		actions,
		compact = true,
		class: className = ''
	}: Props = $props();

	let receipt = $derived(
		resolveReceipt(report ?? outcome, report === undefined ? verification : undefined)
	);
	let actuallyVerified = $derived(receipt.verified);
	let displayOutcome = $derived(receipt.display);
	let status = $derived.by(() => {
		switch (displayOutcome) {
			case 'pending':
				return { label: 'Awaiting result', tone: 'working' } as const;
			case 'accepted':
				return { label: 'Accepted · unverified', tone: 'warning' } as const;
			case 'verified':
				return { label: 'Verified', tone: 'success' } as const;
			case 'unknown':
				return { label: 'Outcome unknown', tone: 'warning' } as const;
			case 'needs_review':
				return { label: 'Needs review', tone: 'warning' } as const;
			case 'rejected':
				return { label: 'Rejected', tone: 'error' } as const;
			case 'held':
				return { label: 'Held · Needs attention', tone: 'warning' } as const;
			case 'failed':
				return { label: 'Failed', tone: 'error' } as const;
			case 'cancelled':
				return { label: 'Cancelled', tone: 'neutral' } as const;
		}
	});
	let followup = $derived.by(() => {
		if (receipt.missingEvidence)
			return 'Verification evidence is missing. Inspect the operation before claiming success.';
		switch (displayOutcome) {
			case 'accepted':
				return 'The request was accepted. The resulting resource has not been verified.';
			case 'unknown':
				return 'Inspect the existing operation before attempting another change. Refreshing is not a retry.';
			case 'needs_review':
				return 'Confirm the current resource before preparing another change.';
			case 'pending':
				return 'An operation is in progress. The final result is not yet known.';
			case 'rejected':
				return 'The operation was not confirmed. Inspect details before any new attempt.';
			case 'held':
				return 'The operation is held. Review the adapter’s requirements before continuing.';
			case 'failed':
				return 'The adapter reported a failure. Inspect details before any new attempt.';
			case 'cancelled':
				return 'The adapter reported cancellation. No successful result is established.';
			default:
				return null;
		}
	});
</script>

<div
	class={['receipt', className]}
	data-knead="result-receipt"
	data-outcome={displayOutcome}
	data-source-outcome={receipt.source}
	data-verified={actuallyVerified}
	data-compact={compact}
	role="group"
	aria-label="Operation result"
>
	<div class="heading" role="status" aria-live="polite" aria-atomic="true">
		<StatusBadge label={status.label} tone={status.tone} />
		{#if operationLabel}<span class="identity" dir="auto">{operationLabel}</span>{/if}
		{#if receipt.message}<p class="followup message" data-part="receipt-message" dir="auto">
				{receipt.message}
			</p>{/if}
	</div>
	<p class="summary" dir="auto">{summary}</p>
	{#if actuallyVerified && receipt.evidence}
		<p class="evidence" dir="auto">{receipt.evidence}</p>
	{:else if followup}
		<p class="followup" dir="auto">{followup}</p>
	{/if}
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.receipt {
			display: grid;
			gap: 0.6rem;
			min-inline-size: 0;
			color: var(--knead-text, #292825);
			font-family: var(--knead-font-body, inherit);
		}
		[data-compact='false'] {
			padding: 1.125rem;
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: var(--knead-radius-md, 0.85rem);
			background: var(--knead-surface, #faf8f3);
		}
		.heading {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem 1rem;
		}
		.message {
			flex: 1 1 100%;
			min-inline-size: 0;
		}
		.identity {
			font-size: 0.75rem;
			line-height: 1.5;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			overflow-wrap: anywhere;
		}
		.summary {
			margin: 0;
			font-size: 0.88rem;
			line-height: 1.6;
			overflow-wrap: anywhere;
		}
		.followup,
		.evidence {
			margin: 0;
			padding-inline-start: 0.75rem;
			border-inline-start: 2px solid var(--knead-border, #d9d4cb);
			font-size: 0.8rem;
			line-height: 1.65;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			overflow-wrap: anywhere;
		}
		[data-outcome='unknown'] .followup,
		[data-outcome='needs_review'] .followup,
		[data-outcome='held'] .followup {
			border-color: var(--knead-accent, #745845);
		}
		[data-outcome='rejected'] .followup,
		[data-outcome='failed'] .followup {
			border-color: var(--knead-danger, #913d32);
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: 0.6rem;
			min-inline-size: 0;
		}
		@container (max-width: 320px) {
			[data-compact='false'] {
				padding: 0.5rem;
			}
			.actions :global(button) {
				min-inline-size: 0;
				max-inline-size: 100%;
				flex: 1 1 100%;
			}
		}
		@media (forced-colors: active) {
			[data-compact='false'] {
				border-color: CanvasText;
			}
			.followup,
			.evidence {
				color: CanvasText;
				border-color: CanvasText;
			}
		}
	}
</style>
