<script lang="ts">
	import { resolveMeter, type MeterLevel, type MeterRegion } from '../internal/meter.js';

	interface Props {
		/** Visible label; also the accessible name. */
		label: string;
		/**
		 * The measured value. For kind="progress", omit it for an indeterminate operation.
		 */
		value?: number;
		min?: number;
		max?: number;
		low?: number;
		high?: number;
		optimum?: number;
		/** meter: a measurement in a known range. progress: completion of a task. */
		kind?: 'meter' | 'progress';
		/** Visible readout, also used as the accessible value text. Defaults to a percentage. */
		valueText?: string;
		/** Words shown when the value is outside its optimum region. */
		lowLabel?: string;
		highLabel?: string;
		/** Secondary text under the bar, such as "412 GB free". */
		description?: string;
		hideLabel?: boolean;
		size?: 'sm' | 'md';
		class?: string;
	}

	let {
		label,
		value,
		min = 0,
		max = 100,
		low,
		high,
		optimum,
		kind = 'meter',
		valueText,
		lowLabel = 'Low',
		highLabel = 'High',
		description,
		hideLabel = false,
		size = 'md',
		class: className
	}: Props = $props();
	const uid = $props.id();

	let indeterminate = $derived(
		kind === 'progress' &&
			(value === undefined ||
				!Number.isFinite(value) ||
				!Number.isFinite(min) ||
				!Number.isFinite(max) ||
				!Number.isFinite(max - min) ||
				max <= min ||
				value < min ||
				value > max)
	);
	let resolved = $derived(resolveMeter({ value: value ?? min, min, max, low, high, optimum }));
	// Progress has no thresholds; only a meter can be outside its optimum.
	let level: MeterLevel = $derived(kind === 'meter' ? resolved.level : 'optimal');
	let region: MeterRegion = $derived(resolved.region);
	let readout = $derived(
		indeterminate
			? valueText?.trim() || 'Progress unknown'
			: (valueText ??
					`${kind === 'progress' && resolved.value < resolved.max ? Math.min(99, Math.round(resolved.fraction * 100)) : Math.round(resolved.fraction * 100)}%`)
	);
	// Name the direction away from the optimum: a low optimum (disk usage) warns "High",
	// a high optimum (battery) warns "Low", a middle optimum names the side it left.
	let status = $derived.by(() => {
		if (level === 'optimal') return undefined;
		if (resolved.optimum < resolved.low) return highLabel;
		if (resolved.optimum > resolved.high) return lowLabel;
		return region === 'low' ? lowLabel : region === 'high' ? highLabel : undefined;
	});
	let spoken = $derived(readout ? [readout, status].filter(Boolean).join(', ') : undefined);
</script>

<div
	class={['knead-meter', className]}
	data-knead="meter"
	data-kind={kind}
	data-level={level}
	data-region={region}
	data-size={size}
	data-indeterminate={indeterminate}
>
	<div class={['header', hideLabel && !indeterminate && 'visually-hidden']}>
		<span id={`${uid}-label`} class={['label', hideLabel && indeterminate && 'visually-hidden']}
			>{label}</span
		>
		{#if readout}
			<span class="readout" aria-hidden="true">
				{#if level !== 'optimal'}<span class="marker"></span>{/if}
				<span>{readout}</span>
				{#if status}<span class="status">{status}</span>{/if}
			</span>
		{/if}
	</div>
	{#if indeterminate}<span id={`${uid}-unknown`} class="visually-hidden">{readout}</span>{/if}
	<div
		class="track"
		role={kind === 'meter' ? 'meter' : 'progressbar'}
		aria-labelledby={`${uid}-label`}
		aria-describedby={[
			indeterminate ? `${uid}-unknown` : '',
			description ? `${uid}-description` : ''
		]
			.filter(Boolean)
			.join(' ') || undefined}
		aria-valuemin={indeterminate ? undefined : resolved.min}
		aria-valuemax={indeterminate ? undefined : resolved.max}
		aria-valuenow={indeterminate ? undefined : resolved.value}
		aria-valuetext={indeterminate ? undefined : spoken}
	>
		<div
			class="fill"
			style:inline-size={indeterminate ? undefined : `${resolved.fraction * 100}%`}
		></div>
	</div>
	{#if description}
		<p id={`${uid}-description`} class="description">{description}</p>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-meter {
			display: grid;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, inherit);
		}
		.header {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			justify-content: space-between;
			gap: var(--knead-space-1, 0.25rem) var(--knead-space-3, 0.75rem);
			min-inline-size: 0;
			font-size: 0.875rem;
			line-height: 1.4;
		}
		.visually-hidden {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.label {
			min-inline-size: 0;
			font-weight: 650;
			overflow-wrap: anywhere;
		}
		.readout {
			min-inline-size: 0;
			max-inline-size: 100%;
			overflow-wrap: anywhere;
			display: inline-flex;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			font-variant-numeric: tabular-nums;
			color: var(--knead-text-secondary, #696158);
		}
		.readout > span {
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		.status {
			font-weight: 700;
			color: var(--knead-text, #292620);
		}
		/* A step toward the text colour, so the word reads at 4.5:1 on the desk too. */
		[data-level='critical'] .status {
			color: color-mix(
				in srgb,
				var(--knead-tone-danger-text, #a52d2b) 88%,
				var(--knead-text, #292620)
			);
		}
		/* Shape carries the level as well as color: diamond for suboptimal, triangle for critical. */
		.marker {
			inline-size: 0.55rem;
			block-size: 0.55rem;
			flex: none;
			background: currentColor;
		}
		[data-level='suboptimal'] .marker {
			color: var(--knead-text, #292620);
			transform: rotate(45deg);
			border-radius: 1px;
		}
		[data-level='critical'] .marker {
			inline-size: 0.7rem;
			block-size: 0.65rem;
			color: var(--knead-tone-danger-text, #a52d2b);
			clip-path: polygon(50% 0, 100% 100%, 0 100%);
		}
		.track {
			position: relative;
			block-size: 0.625rem;
			overflow: hidden;
			border: 1px solid var(--knead-border, #d2cbc0);
			border-radius: var(--knead-radius-full, 999px);
			background: var(--knead-surface-muted, #e9e4dc);
		}
		[data-size='sm'] .track {
			block-size: 0.375rem;
		}
		.fill {
			block-size: 100%;
			max-inline-size: 100%;
			border-radius: inherit;
			background: var(--knead-accent, #684936);
			transition: inline-size var(--knead-duration-medium, 200ms) var(--knead-ease, ease);
		}
		/* Progress is a measurement, not a completion animation; never trail a lower value. */
		[data-kind='progress'] .fill {
			transition: none;
		}
		[data-level='suboptimal'] .fill {
			background: var(--knead-text, #292620);
		}
		/* Critical adds a stripe texture so the state survives without color. */
		[data-level='critical'] .fill {
			background: repeating-linear-gradient(
				135deg,
				var(--knead-tone-danger-text, #a52d2b) 0 0.3rem,
				color-mix(in srgb, var(--knead-tone-danger-text, #a52d2b) 70%, transparent) 0.3rem 0.5rem
			);
		}
		[data-indeterminate='true'] .fill {
			inline-size: 35%;
			animation: knead-meter-indeterminate 1.4s var(--knead-ease, ease) infinite;
		}
		@keyframes knead-meter-indeterminate {
			from {
				transform: translateX(-100%);
			}
			to {
				transform: translateX(300%);
			}
		}
		.description {
			margin: 0;
			font-size: 0.8rem;
			line-height: 1.5;
			color: var(--knead-text-secondary, #696158);
			overflow-wrap: anywhere;
		}
		/* Without motion, a static faded bar plus the progressbar role still reports work in progress. */
		:global([data-motion='reduced']) [data-indeterminate='true'] .fill,
		:global([data-motion='none']) [data-indeterminate='true'] .fill {
			animation: none;
			inline-size: 100%;
			opacity: 0.45;
		}
		@media (prefers-reduced-motion: reduce) {
			.fill {
				transition: none;
			}
			[data-indeterminate='true'] .fill {
				animation: none;
				inline-size: 100%;
				opacity: 0.45;
			}
		}
		@media (forced-colors: active) {
			.fill,
			[data-level] .fill {
				background: CanvasText;
			}
			.marker {
				background: CanvasText;
			}
		}
	}
</style>
