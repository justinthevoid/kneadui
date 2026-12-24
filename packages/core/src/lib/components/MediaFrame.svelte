<script lang="ts" module>
	/** Bounds prevent malformed caller geometry from creating an unbounded frame. */
	export function validMediaRatio(ratio: number): boolean {
		return Number.isFinite(ratio) && ratio >= 1 / 8 && ratio <= 8;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		ratio = 16 / 9,
		children,
		class: className = ''
	}: {
		/** Width divided by height, between 1:8 and 8:1. Invalid values use 16:9. */
		ratio?: number;
		children: Snippet;
		class?: string;
	} = $props();

	let frameRatio = $derived(validMediaRatio(ratio) ? ratio : 16 / 9);
</script>

<div
	class={['knead-media-frame', className]}
	data-knead="media-frame"
	style:--frame-ratio={frameRatio}
>
	<div class="content">{@render children()}</div>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-media-frame {
			position: relative;
			box-sizing: border-box;
			inline-size: 100%;
			min-inline-size: 0;
			border-radius: var(--knead-radius-inner);
			/* Viewing reference, not branded chrome: identical neutral grayscale in both modes. */
			background: #202020;
			color: #f2f2f2;
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			align-items: center;
		}
		/* The ratio, in the same cell as the content, so taller content grows the frame. On the
		   frame itself, Safari keeps the ratio's height and the content spills out. */
		.knead-media-frame::before {
			content: '';
			grid-area: 1 / 1;
			inline-size: 100%;
			aspect-ratio: var(--frame-ratio);
		}
		.knead-media-frame:focus-within {
			outline: 2px solid var(--knead-focus, Highlight);
			outline-offset: 2px;
		}
		.content {
			grid-area: 1 / 1;
			display: grid;
			place-items: center;
			min-inline-size: 0;
			border-radius: inherit;
			overflow-wrap: anywhere;
		}
		.content > :global(*) {
			min-inline-size: 0;
			min-block-size: 0;
			max-inline-size: 100%;
		}
		.content > :global(img),
		.content > :global(video),
		.content > :global(svg),
		.content > :global(canvas) {
			display: block;
			position: absolute;
			inset: 0;
			border-radius: inherit;
			inline-size: 100%;
			block-size: 100%;
			object-fit: contain;
		}
		/* Caller-owned wrappers keep their own layout. Bound nested media's width,
		   but allow text/controls and wrappers to grow instead of clipping them. */
		.content :global(img),
		.content :global(video),
		.content :global(svg),
		.content :global(canvas) {
			max-inline-size: 100%;
		}
		@media (forced-colors: active) {
			.knead-media-frame {
				background: Canvas;
				color: CanvasText;
				outline: 1px solid CanvasText;
				outline-offset: -1px;
			}
			.knead-media-frame:focus-within {
				outline: 2px solid Highlight;
				outline-offset: -2px;
			}
		}
	}
</style>
