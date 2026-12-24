<script lang="ts">
	import Slider from './Slider.svelte';

	interface Props {
		observedPosition: number | null | undefined;
		duration: number | null | undefined;
		/** Change when the target or outcome context invalidates an active edit. */
		resetKey: string | number;
		requestedPosition?: number;
		requestedThumb?: boolean;
		disabled?: boolean;
		busy?: boolean;
		rangeVisible?: boolean;
		label?: string;
		unavailableLabel?: string;
		explanation?: string;
		formatValue?: (value: number) => string;
		onpreview?: (value: number) => void;
		oncancel?: () => void;
		oncommit?: (value: number) => void;
	}

	let {
		observedPosition,
		duration,
		resetKey,
		requestedPosition,
		requestedThumb = false,
		disabled = false,
		busy = false,
		rangeVisible = true,
		label = 'Seek',
		unavailableLabel = 'Time unavailable',
		explanation,
		formatValue,
		onpreview,
		oncancel,
		oncommit
	}: Props = $props();

	type Draft = {
		value: number;
		resetKey: string | number;
		duration: number | null | undefined;
		cancel: (() => void) | undefined;
	};
	let draft = $state.raw<Draft | null>(null);
	let observed = $derived(validTime(observedPosition) ? observedPosition : undefined);
	let knownDuration = $derived(validTime(duration) ? duration : undefined);
	let usableRange = $derived(
		observed !== undefined &&
			knownDuration !== undefined &&
			knownDuration > 0 &&
			observed <= knownDuration
	);
	let inactive = $derived(disabled || !rangeVisible || !usableRange);
	let requested = $derived(validTime(requestedPosition) ? requestedPosition : undefined);
	let value = $derived(requestedThumb && requested !== undefined ? requested : (observed ?? 0));
	let activeDraft = $derived(
		draft && !inactive && Object.is(draft.resetKey, resetKey) && Object.is(draft.duration, duration)
			? draft
			: null
	);

	function validTime(seconds: number | null | undefined): seconds is number {
		return typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0;
	}
	function time(seconds: number | undefined) {
		if (seconds === undefined) return '—';
		const total = Math.floor(seconds);
		return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
	}
	function accessibleValue(seconds: number) {
		if (!usableRange) return unavailableLabel;
		return formatValue?.(seconds) ?? time(seconds) + ' of ' + time(knownDuration);
	}
	function preview(seconds: number) {
		draft = { value: seconds, resetKey, duration, cancel: draft?.cancel ?? oncancel };
		onpreview?.(seconds);
	}
	function cancel() {
		const abandoned = draft;
		draft = null;
		abandoned?.cancel?.();
	}
	function commit(seconds: number) {
		const current = activeDraft;
		const abandoned = draft;
		// Clear local presentation only. The parent still needs its domain draft to guard the commit.
		draft = null;
		if (!current || !validTime(seconds) || seconds > (knownDuration ?? 0)) {
			abandoned?.cancel?.();
			return;
		}
		oncommit?.(seconds);
	}
</script>

<div class="knead-seek-control" data-knead="seek-control">
	<!-- Keep the native input mounted across unavailable observations and source replacement. -->
	<div class="range" hidden={!rangeVisible}>
		<Slider
			{label}
			{value}
			min={0}
			max={knownDuration ?? 0}
			step={1}
			disabled={inactive}
			{busy}
			{resetKey}
			showLabel={false}
			formatValue={accessibleValue}
			onpreview={preview}
			oncancel={cancel}
			oncommit={commit}
		/>
	</div>
	{#if (!usableRange || !rangeVisible) && !explanation}
		<p class="unavailable">{unavailableLabel}</p>
	{/if}
	<div class="time-row">
		<span data-knead="confirmed-position">{time(observed)}</span>
		<span class="feedback">
			{#if activeDraft}
				<span data-knead="seek-preview">Preview {time(activeDraft.value)}</span>
			{:else if requested !== undefined}
				<span data-knead="seek-requested">Requested {time(requested)}</span>
			{/if}
		</span>
		<span>{time(knownDuration)}</span>
	</div>
	{#if explanation}<p class="explanation">{explanation}</p>{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-seek-control,
		.range {
			min-inline-size: 0;
		}
		.range {
			/* Leave room for the native input's external focus outline. */
			padding-block-end: 0.375rem;
		}
		.time-row {
			display: flex;
			align-items: baseline;
			justify-content: space-between;
			gap: 0.5rem;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.72rem;
			font-variant-numeric: tabular-nums;
			line-height: 1.5;
		}
		.feedback {
			flex: 1;
			min-inline-size: 0;
			text-align: center;
			color: var(--knead-accent, #745845);
			overflow-wrap: anywhere;
		}
		.explanation,
		.unavailable {
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.72rem;
			line-height: 1.5;
			overflow-wrap: anywhere;
		}
		.explanation {
			margin: 0.5rem 0 0;
		}
		.unavailable {
			margin: 0;
			padding-block: 0.5rem;
			text-align: center;
		}
	}
</style>
