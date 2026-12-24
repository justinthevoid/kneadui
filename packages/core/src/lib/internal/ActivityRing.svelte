<script lang="ts">
	import { untrack } from 'svelte';
	import { useMotion } from '../motion/motion.svelte.js';
	import type { Outcome } from '../types.js';

	let { status, percent }: { status: Outcome<void>['status']; percent?: number } = $props();
	const motion = useMotion();
	let circle: SVGCircleElement | undefined = $state();
	let previous: number | undefined;
	let previousStatus: Outcome<void>['status'] | undefined;
	const offset = $derived(100 - (status === 'confirmed' ? 100 : (percent ?? 0)));

	$effect(() => {
		const node = circle;
		const next = percent;
		const state = status;
		const before = previous;
		const priorState = previousStatus;
		previous = next;
		previousStatus = state;
		// Initial, unknown, lower/reset, and terminal values settle immediately.
		// An increasing pending observation may catch up to that actual snapshot.
		if (
			!node ||
			state !== 'pending' ||
			priorState !== 'pending' ||
			next === undefined ||
			before === undefined ||
			next <= before
		)
			return;
		const run = untrack(() =>
			motion.play(
				node,
				[{ strokeDashoffset: String(100 - before) }, { strokeDashoffset: String(100 - next) }],
				{ duration: motion.values(node).slow, easing: 'ease-out' }
			)
		);
		return () => run?.stop();
	});
</script>

<svg
	class="ring"
	data-part="activity-ring"
	data-state={status}
	data-unknown={(percent === undefined && status === 'pending') || undefined}
	viewBox="0 0 32 32"
	aria-hidden="true"
>
	<circle class="track" cx="16" cy="16" r="12.8" fill="none" stroke-width="2.5" />
	<circle
		bind:this={circle}
		class="progress"
		data-part="activity-ring-progress"
		cx="16"
		cy="16"
		r="12.8"
		fill="none"
		stroke-width="2.5"
		pathLength="100"
		stroke-dasharray="100"
		stroke-dashoffset={offset}
		transform="rotate(-90 16 16)"
	/>
	{#if status === 'confirmed'}
		<path
			data-part="activity-check"
			d="m10 16 4 4 8-8"
			fill="none"
			stroke="currentColor"
			stroke-width="2.1"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
	{:else if status === 'failed'}
		<path
			d="M16 9v8m0 5h.01"
			fill="none"
			stroke="currentColor"
			stroke-width="2.2"
			stroke-linecap="round"
		/>
	{:else if percent === undefined}
		<circle cx="16" cy="16" r="1.5" fill="currentColor" />
	{/if}
</svg>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.ring {
			display: block;
			inline-size: 30px;
			block-size: 30px;
			flex: none;
			overflow: visible;
			color: var(--knead-island-text, var(--knead-text));
		}
		.track {
			stroke: var(--knead-island-track, var(--knead-border));
		}
		.progress {
			stroke: var(--knead-island-accent, var(--knead-tone-info-edge));
			stroke-linecap: butt;
		}
		[data-unknown] .track {
			stroke-dasharray: 3 3;
		}
		[data-unknown] .progress {
			visibility: hidden;
		}
		[data-state='failed'] .track,
		[data-state='failed'] .progress {
			stroke: var(--knead-tone-danger-edge);
		}
		[data-state='confirmed'] .progress {
			stroke: var(--knead-tone-success-edge);
		}
		@media (forced-colors: active) {
			.track {
				stroke: GrayText;
			}
			.progress {
				stroke: CanvasText;
			}
			.ring {
				color: CanvasText;
			}
		}
	}
</style>
