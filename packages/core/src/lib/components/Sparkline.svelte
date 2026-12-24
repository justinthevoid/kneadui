<script module lang="ts">
	export interface SparklineProps {
		/** Values oldest first. Only the shape is drawn: no axes, labels or dots. */
		points: readonly number[];
		/** What the line covers, read by screen readers, for example "Last 7 days". */
		label: string;
		/** A dashed line, for history that is out of date. */
		dashed?: boolean;
		/** Allow a one-time entrance for valid history. Stale history is always still. */
		animated?: boolean;
		class?: string;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { useMotion } from '../motion/motion.svelte.js';
	import { sparkBox, sparkPaths } from '../internal/sparkline.js';

	let {
		points,
		label,
		dashed = false,
		animated = true,
		class: className
	}: SparklineProps = $props();

	let paths = $derived(sparkPaths(points));
	const motion = useMotion();
	let svg: SVGSVGElement | undefined = $state();
	let entered = false;

	$effect(() => {
		const element = svg;
		const line = paths.line;
		const allow = animated && !dashed;
		if (!element || !line || entered) return;
		// The first valid history consumes the entrance, including still/restricted history.
		// A changed path or disabled entrance stops the old run at the readable final SVG.
		entered = true;
		if (!allow) return;
		const run = untrack(() =>
			motion.play(element, [
				{ clipPath: 'inset(-4px 100% -4px -4px)', opacity: 0 },
				{ clipPath: 'inset(-4px -4px -4px -4px)', opacity: 1 }
			])
		);
		return () => run?.stop();
	});
</script>

<svg
	bind:this={svg}
	class={['knead-sparkline', className]}
	data-knead="sparkline"
	data-dashed={dashed || undefined}
	viewBox={`0 0 ${sparkBox.width} ${sparkBox.height}`}
	preserveAspectRatio="none"
	role="img"
	aria-label={label}
>
	{#if paths.line}
		<path class="area" d={paths.area} />
		<path class="line" d={paths.line} />
	{/if}
</svg>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-sparkline {
			display: block;
			inline-size: 100%;
			block-size: var(--knead-sparkline-height, 2rem);
			overflow: visible;
			animation-duration: var(--knead-duration-slow, 420ms);
			animation-timing-function: var(--knead-ease, ease);
			color: var(
				--knead-sparkline-stroke,
				var(--knead-text-secondary, var(--knead-text-muted, #696158))
			);
		}
		.line {
			fill: none;
			stroke: currentColor;
			stroke-width: var(--knead-sparkline-width, 2px);
			stroke-linejoin: round;
			stroke-linecap: round;
			/* The stroke keeps its width however wide or tall the chart is drawn. */
			vector-effect: non-scaling-stroke;
		}
		.area {
			fill: var(--knead-sparkline-fill, color-mix(in srgb, currentColor 10%, transparent));
			stroke: none;
		}
		[data-dashed] .line {
			stroke-dasharray: 4 4;
		}
		@media (forced-colors: active) {
			.line {
				stroke: CanvasText;
			}
			.area {
				fill: none;
			}
		}
	}
</style>
