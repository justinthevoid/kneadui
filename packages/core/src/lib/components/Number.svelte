<script module lang="ts">
	import type { Outcome } from '../types.js';
	import type { ComponentProps } from 'svelte';
	import type { NumberFlow as NumberFlowComponent } from '../motion/number-flow.js';

	export interface NumberProps {
		/** App-supplied observation and operation outcome, never a local prediction. */
		outcome: Outcome<number>;
		/** Optional context for the single accessible value announcement. */
		label?: string;
		format?: Intl.NumberFormatOptions;
		prefix?: string;
		suffix?: string;
		size?: 'inherit' | 'm' | 'l' | 'xl';
	}
</script>

<script lang="ts">
	import { useKneadHost } from '../host/context.svelte.js';
	import { NumberFlow } from '../motion/number-flow.js';

	let {
		outcome,
		label,
		format,
		prefix = '',
		suffix = '',
		size = 'inherit'
	}: NumberProps = $props();
	const host = useKneadHost();
	const finite = (value: number | undefined): value is number =>
		typeof value === 'number' && globalThis.Number.isFinite(value);

	let value = $derived(outcome.status === 'confirmed' ? outcome.value : outcome.previous);
	let locale = $derived(host.locale);
	let formatter = $derived(new Intl.NumberFormat(locale, format));
	// NumberFlow 0.6 parses individual ASCII digits and cannot render exponent notation.
	// Preserve the actual locale and format with still text when its engine cannot do so.
	let flowFormat = $derived(
		format?.notation === 'scientific' || format?.notation === 'engineering'
			? null
			: (format as ComponentProps<typeof NumberFlowComponent>['format'] | undefined)
	);
	// Measure the actual localized text using the same type role as the number. If
	// it cannot fit, prefer readable, wrapping text to an unwrappable digit engine.
	let availableWidth = $state(0);
	let textWidth = $state(0);
	let rollable = $derived(
		formatter.resolvedOptions().numberingSystem === 'latn' &&
			(availableWidth === 0 || textWidth <= availableWidth + 1)
	);
	const readable = (value: number) => prefix + formatter.format(value) + suffix;
	let current = $derived(finite(value) ? readable(value) : 'No confirmed value');
	let caption = $derived.by(() => {
		if (outcome.status === 'pending') {
			const proposed = finite(outcome.proposed) ? ': ' + readable(outcome.proposed) : '';
			return 'Pending' + proposed + (outcome.message ? ' — ' + outcome.message : '');
		}
		if (outcome.status === 'failed') return 'Failed: ' + outcome.reason;
		return '';
	});
	let announcement = $derived(
		[
			label,
			outcome.status !== 'confirmed' && finite(value) ? 'Last confirmed: ' + current : current,
			caption
		]
			.filter(Boolean)
			.join('. ')
	);
</script>

<span
	class="number"
	data-knead="number"
	data-state={outcome.status}
	data-size={size}
	bind:clientWidth={availableWidth}
>
	<span class="visual" aria-hidden="true">
		<span class="measure-window"
			><span class="value measure" bind:offsetWidth={textWidth}>{current}</span></span
		>
		<span class="value" data-part="value">
			{#if finite(value) && rollable && flowFormat !== null}
				<NumberFlow
					{value}
					locales={locale}
					format={flowFormat}
					{prefix}
					{suffix}
					animated={outcome.status === 'confirmed'}
				/>
			{:else if finite(value)}
				<span>{current}</span>
			{:else}
				<span data-part="unknown">—</span>
			{/if}
		</span>
		{#if caption}<span class="caption" data-part="outcome">{caption}</span>{/if}
	</span>
	<span class="visually-hidden" data-part="announcement" role="status" aria-atomic="true"
		>{announcement}</span
	>
</span>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.number {
			display: inline-block;
			position: relative;
			max-inline-size: 100%;
			min-inline-size: 0;
			color: var(--knead-text);
			font-variant-numeric: var(--knead-font-numeric);
		}
		.visual {
			display: inline-flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: var(--knead-space-2);
			max-inline-size: 100%;
		}
		.value {
			min-inline-size: 0;
			max-inline-size: 100%;
			overflow-wrap: anywhere;
			overflow: clip;
		}
		.measure-window {
			position: absolute;
			inline-size: 0;
			block-size: 0;
			overflow: hidden;
			visibility: hidden;
			pointer-events: none;
		}
		.measure {
			display: inline-block;
			inline-size: max-content;
			max-inline-size: none;
			white-space: nowrap;
		}
		[data-size='m'] .value {
			font-size: var(--knead-type-number-m-size);
			font-weight: var(--knead-type-number-m-weight);
		}
		[data-size='l'] .value {
			font-size: var(--knead-type-number-l-size);
			font-weight: var(--knead-type-number-l-weight);
			letter-spacing: var(--knead-type-number-l-tracking);
		}
		[data-size='xl'] .value {
			font-size: var(--knead-type-number-xl-size);
			font-weight: var(--knead-type-number-xl-weight);
			letter-spacing: var(--knead-type-number-xl-tracking);
		}
		.caption {
			color: var(--knead-text);
			border-inline-start: 2px solid var(--knead-tone-info-edge);
			padding-inline-start: var(--knead-space-2);
			font-size: var(--knead-type-meta-size);
			font-weight: var(--knead-type-meta-weight);
			overflow-wrap: anywhere;
			min-inline-size: 0;
		}
		[data-state='failed'] .caption {
			border-inline-start-color: var(--knead-tone-danger-edge);
		}
		.visually-hidden {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
</style>
