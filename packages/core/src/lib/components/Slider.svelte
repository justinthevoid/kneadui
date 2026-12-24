<script lang="ts">
	import { onDestroy, untrack } from 'svelte';

	interface Props {
		value: number;
		label: string;
		min?: number;
		max?: number;
		step?: number;
		disabled?: boolean;
		busy?: boolean;
		/** Change to abandon an edit without replacing the focused input. */
		resetKey?: string | number;
		showLabel?: boolean;
		formatValue?: (value: number) => string;
		onpreview?: (value: number) => void;
		oncommit?: (value: number) => void;
		oncancel?: () => void;
		id?: string;
		name?: string;
		class?: string;
	}

	let {
		value,
		label,
		min = 0,
		max = 100,
		step = 1,
		disabled = false,
		busy = false,
		resetKey,
		showLabel = true,
		formatValue,
		onpreview,
		oncommit,
		oncancel,
		id,
		name,
		class: className = ''
	}: Props = $props();
	const uid = $props.id();
	type EditContext = {
		resetKey: string | number | undefined;
		min: number;
		max: number;
		step: number;
		disabled: boolean;
	};
	type Draft = {
		value: number;
		context: EditContext;
		cancel: (() => void) | undefined;
	};
	let draft = $state.raw<Draft | null>(null);
	let inputElement: HTMLInputElement | undefined = $state();
	// Gesture metadata is not rendered and does not need reactive proxies.
	type PointerGesture = {
		id: number;
		context: EditContext;
		down: boolean;
		invalid: boolean;
		/** Let go after it was called off, while Firefox still sends that press's last value. */
		settling: boolean;
		ambiguousBlur: boolean;
		focusFallback: EventTarget | null;
		lastFocusEvent: FocusEvent | null;
	};
	let pointer: PointerGesture | null = null;
	let releaseCleanup: ReturnType<typeof setTimeout> | undefined;
	let stopHandoffWatch: (() => void) | undefined;
	let safeMin = $derived(Number.isFinite(min) ? min : 0);
	let safeMax = $derived(Math.max(safeMin, Number.isFinite(max) ? max : safeMin));
	let safeStep = $derived(Number.isFinite(step) && step > 0 ? step : 1);
	let safeValue = $derived(clamp(value));
	let inactive = $derived(disabled || safeMax === safeMin);
	let validDraft = $derived(
		draft !== null && !inactive && sameContext(draft.context, readContext()) ? draft : null
	);
	// Invalid drafts never reach the view, even before the cancellation effect runs.
	let displayed = $derived(clamp(validDraft?.value ?? safeValue));
	let percent = $derived(
		safeMax > safeMin ? ((displayed - safeMin) / (safeMax - safeMin)) * 100 : 0
	);
	let inputId = $derived(id ?? 'knead-slider-' + uid);

	function readContext(): EditContext {
		return { resetKey, min, max, step, disabled };
	}
	function sameContext(a: EditContext, b: EditContext) {
		return (
			Object.is(a.resetKey, b.resetKey) &&
			Object.is(a.min, b.min) &&
			Object.is(a.max, b.max) &&
			Object.is(a.step, b.step) &&
			a.disabled === b.disabled
		);
	}
	function clamp(next: number) {
		return Math.min(safeMax, Math.max(safeMin, Number.isFinite(next) ? next : safeMin));
	}
	function restoreInput() {
		if (inputElement) inputElement.value = String(safeValue);
	}
	function clearReleaseCleanup() {
		if (releaseCleanup !== undefined) {
			clearTimeout(releaseCleanup);
			releaseCleanup = undefined;
		}
	}
	function clearHandoffWatch() {
		stopHandoffWatch?.();
		stopHandoffWatch = undefined;
	}
	function cancel() {
		clearReleaseCleanup();
		clearHandoffWatch();
		const abandoned = draft;
		// Clear ownership first: blur, reset and pointercancel may occur together.
		draft = null;
		if (pointer?.down) pointer.invalid = true;
		restoreInput();
		abandoned?.cancel?.();
	}
	function pointerDown(event: PointerEvent) {
		if (inactive || event.button !== 0) return;
		cancel();
		pointer = {
			id: event.pointerId,
			context: readContext(),
			down: true,
			invalid: false,
			settling: false,
			ambiguousBlur: false,
			focusFallback: null,
			lastFocusEvent: null
		};
	}
	function pointerUp(event: PointerEvent) {
		const gesture = pointer;
		if (!gesture || gesture.id !== event.pointerId) return;
		gesture.down = false;
		if (gesture.invalid) {
			gesture.settling = true;
			setTimeout(() => (gesture.settling = false), 0);
		}
		// A native range can lose element focus during a WebKit mouse press, before
		// pointerup/mouseup/change. Only the native change may commit the draft.
		// If no change follows the release, abandon the ambiguous focus loss.
		if (gesture.ambiguousBlur && !gesture.invalid) {
			clearReleaseCleanup();
			releaseCleanup = setTimeout(() => {
				releaseCleanup = undefined;
				if (pointer === gesture && !gesture.down) {
					cancel();
					pointer = null;
				}
			}, 0);
		}
		// Keep invalidation until change consumes it or a fresh gesture begins.
	}
	function watchHandoff() {
		clearHandoffWatch();
		const root = inputElement?.getRootNode();
		// A focus transfer wholly inside a shadow root need not reach window.
		// Escape already belongs to the existing heldEscape capture handler.
		if (!(root instanceof ShadowRoot)) return;
		const localFocus = (event: Event) => focusIn(event as FocusEvent);
		root.addEventListener('focusin', localFocus, true);
		stopHandoffWatch = () => root.removeEventListener('focusin', localFocus, true);
	}
	function blur(event: FocusEvent) {
		const next = event.relatedTarget;
		const enclosing =
			next instanceof Node && inputElement !== undefined && next.contains(inputElement);
		if (
			pointer?.down &&
			!pointer.invalid &&
			event.isTrusted &&
			(next === null || enclosing) &&
			inputElement?.ownerDocument.hasFocus()
		) {
			// WebKit can focus the enclosing dialog/region rather than a clicked
			// range. This is still the same pointer gesture, not a new control.
			pointer.ambiguousBlur = true;
			pointer.focusFallback = next;
			watchHandoff();
			return;
		}
		cancel();
	}
	function focusIn(event: FocusEvent) {
		if (!pointer?.ambiguousBlur || !inputElement || pointer.lastFocusEvent === event) return;
		pointer.lastFocusEvent = event;
		const path = event.composedPath();
		if (pointer.focusFallback !== null && path[0] === pointer.focusFallback) {
			// Consume only the enclosing target reported by the initial blur.
			pointer.focusFallback = null;
			return;
		}
		if (!path.includes(inputElement)) cancel();
	}
	function windowBlur(event: FocusEvent) {
		if (event.target === window) cancel();
	}
	// The trusted native pointer-focus handoff may put keyboard focus on the
	// enclosing region rather than the range. Escape still belongs to that
	// held edit; unrelated focus has already invalidated it in focusIn().
	function heldEscape(event: KeyboardEvent) {
		if (
			event.key !== 'Escape' ||
			!pointer?.down ||
			pointer.invalid ||
			!pointer.ambiguousBlur ||
			draft === null
		)
			return;
		const source = event.composedPath()[0];
		if (!(source instanceof Node) || !inputElement || !source.contains(inputElement)) {
			cancel();
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		cancel();
	}
	function pointerCancel(event: PointerEvent) {
		if (pointer?.id !== event.pointerId) return;
		pointer.invalid = true;
		pointer.down = false;
		cancel();
	}

	function preview(event: Event) {
		const context = readContext();
		if (inactive) {
			cancel();
			return;
		}
		if (pointer && (pointer.invalid || !sameContext(pointer.context, context))) {
			if (pointer.down || pointer.settling) {
				cancel();
				return;
			}
			// A new input after release also supports assistive-technology edits.
			pointer = null;
		}
		if (draft && !sameContext(draft.context, context)) cancel();
		const next = clamp((event.currentTarget as HTMLInputElement).valueAsNumber);
		draft = { value: next, context, cancel: draft?.cancel ?? oncancel };
		onpreview?.(next);
	}
	function commit(event: Event) {
		const context = readContext();
		const next = clamp((event.currentTarget as HTMLInputElement).valueAsNumber);
		if (
			inactive ||
			(pointer && (pointer.invalid || !sameContext(pointer.context, context))) ||
			!draft ||
			!sameContext(draft.context, context) ||
			// A change must match the value actually previewed in this edit.
			next !== draft.value
		) {
			cancel();
			// An early/stale change must not re-enable a pointer that is still held.
			if (!pointer?.down) pointer = null;
			return;
		}
		clearReleaseCleanup();
		clearHandoffWatch();
		draft = null;
		pointer = null;
		oncommit?.(next);
		// Native input/change can arrive before a render. Restore even if displayed never changed.
		restoreInput();
	}
	/** The keys a native range answers. */
	const steps = [
		'ArrowLeft',
		'ArrowRight',
		'ArrowUp',
		'ArrowDown',
		'Home',
		'End',
		'PageUp',
		'PageDown'
	];
	function keydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && draft !== null) {
			event.preventDefault();
			cancel();
		} else if (steps.includes(event.key)) {
			if (pointer?.ambiguousBlur || (draft && !sameContext(draft.context, readContext()))) cancel();
			pointer = null;
			// Let the browser emit input/change for keyboard edits; never commit here.
			mirrorArrows(event);
		}
	}
	/**
	 * Firefox sends no change event when a key brings back a value it has already reported, such as
	 * the same step again after the app refused it. By key up, a draft still open is that step.
	 */
	function keyup(event: KeyboardEvent) {
		if (draft !== null && pointer === null && steps.includes(event.key)) commit(event);
	}
	/**
	 * Safari keeps Left as "less" in a right-to-left layout, though it mirrors the track. This steps
	 * the native input the way it looks, and sends the events the browser would have.
	 */
	function mirrorArrows(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const input = event.currentTarget as HTMLInputElement;
		if (getComputedStyle(input).direction !== 'rtl') return;
		event.preventDefault();
		const before = input.value;
		if (event.key === 'ArrowLeft') input.stepUp();
		else input.stepDown();
		if (input.value === before) return;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
	}

	$effect.pre(() => {
		const context = readContext();
		// Observe only the explicit edit contract, not value updates or callbacks.
		untrack(() => {
			if (pointer && !sameContext(pointer.context, context)) pointer.invalid = true;
			if (draft && !sameContext(draft.context, context)) cancel();
		});
	});
	onDestroy(cancel);
</script>

<svelte:window
	onpointerup={pointerUp}
	onpointercancel={pointerCancel}
	onblur={windowBlur}
	onfocusincapture={focusIn}
	onkeydowncapture={heldEscape}
/>

<div
	class={['knead-slider', className]}
	data-knead="slider"
	data-busy={busy}
	data-previewing={validDraft !== null}
>
	<div class:visually-hidden={!showLabel} class="label-row">
		<label for={inputId}>{label}</label>
		<span aria-hidden="true">{formatValue ? formatValue(displayed) : displayed}</span>
	</div>
	<div class="range" class:inactive style:--fill={percent + '%'}>
		<span class="track" aria-hidden="true"><span class="track-fill"></span></span>
		<input
			bind:this={inputElement}
			id={inputId}
			{name}
			type="range"
			min={safeMin}
			max={safeMax}
			step={safeStep}
			value={displayed}
			disabled={inactive}
			aria-label={label}
			aria-valuetext={formatValue ? formatValue(displayed) : undefined}
			aria-busy={busy || undefined}
			oninput={preview}
			onchange={commit}
			onpointerdown={pointerDown}
			onblur={blur}
			onkeydown={keydown}
			onkeyup={keyup}
		/>
	</div>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-slider {
			min-inline-size: 0;
		}
		.label-row {
			display: flex;
			justify-content: space-between;
			gap: var(--knead-space-2, 0.5rem);
			font-size: var(--knead-type-label-size, 0.8rem);
			overflow-wrap: anywhere;
		}
		.label-row span {
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-variant-numeric: var(--knead-font-numeric, tabular-nums);
			text-align: end;
		}
		.range {
			position: relative;
		}
		.range.inactive {
			opacity: 0.45;
		}
		/* Paint the rail separately from the native input. Logical inline sizing
		   follows the actual computed direction, including CSS-only RTL. */
		.track {
			position: absolute;
			inset-inline: 0;
			inset-block: 0;
			margin-block: auto;
			block-size: 0.35rem;
			border-radius: var(--knead-radius-pill, 999px);
			background: var(--knead-surface-muted, #e5e0d7);
			overflow: hidden;
			pointer-events: none;
		}
		.track-fill {
			display: block;
			inline-size: var(--fill);
			block-size: 100%;
			background: var(--knead-accent, #745845);
		}
		.track::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: inherit;
			box-shadow: inset 0 0 0 1px var(--knead-text-secondary, GrayText);
		}
		input {
			position: relative;
			display: block;
			box-sizing: border-box;
			appearance: none;
			-webkit-appearance: none;
			inline-size: 100%;
			block-size: max(var(--knead-control-size, 2.75rem), 2rem);
			margin: 0;
			padding: 0;
			background: transparent;
			color: var(--knead-accent, #745845);
			cursor: pointer;
			touch-action: pan-y;
		}
		input::-webkit-slider-runnable-track {
			block-size: 0.35rem;
			background: transparent;
		}
		input::-moz-range-track {
			block-size: 0.35rem;
			background: transparent;
		}
		input::-moz-range-progress {
			background: transparent;
		}
		input::-webkit-slider-thumb {
			appearance: none;
			-webkit-appearance: none;
			block-size: 1.1rem;
			inline-size: 1.1rem;
			margin-block-start: -0.375rem;
			border: 2px solid var(--knead-accent, #745845);
			border-radius: 50%;
			background: var(--knead-surface-raised, #fffefa);
			box-shadow: var(--knead-shadow-sm, 0 1px 3px #0002);
		}
		input::-moz-range-thumb {
			block-size: 0.9rem;
			inline-size: 0.9rem;
			border: 2px solid var(--knead-accent, #745845);
			border-radius: 50%;
			background: var(--knead-surface-raised, #fffefa);
		}
		input:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 2px;
			border-radius: var(--knead-radius-inner, 0.5rem);
		}
		input:disabled {
			cursor: not-allowed;
		}
		.visually-hidden {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		@media (forced-colors: active) {
			.track {
				display: none;
			}
			input {
				appearance: auto;
				-webkit-appearance: auto;
				accent-color: Highlight;
			}
		}
	}
</style>
