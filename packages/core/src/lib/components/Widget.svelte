<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/** What a widget shows now: small, medium, large, or only its header strip. */
	export type WidgetSize = 'S' | 'M' | 'L' | 'H';

	/**
	 * One widget's content at the size the board gives it. The board's tile is a button that opens
	 * the widget, so every snippet holds phrasing content only: spans, text, icons, no controls.
	 */
	export interface WidgetProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
		/** The size `WidgetBoard` hands its `widget` snippet. */
		size: WidgetSize;
		/** 2x1 cells: the one thing worth knowing. */
		small: Snippet;
		/** 4x1 cells. Falls back to `small`. */
		medium?: Snippet;
		/** 4x2 cells. Falls back to `medium`, then `small`. */
		large?: Snippet;
		/** The header strip's end, beside the label: a count. Empty when left out. */
		strip?: Snippet;
	}
</script>

<script lang="ts">
	let { size, small, medium, large, strip, class: className, ...rest }: WidgetProps = $props();

	let content = $derived(
		size === 'H'
			? strip
			: size === 'S'
				? small
				: size === 'M'
					? (medium ?? small)
					: (large ?? medium ?? small)
	);
</script>

<span {...rest} class={['widget', className]} data-knead="widget" data-size={size}>
	{@render content?.()}
</span>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.widget {
			display: flex;
			flex: 1;
			flex-direction: column;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			min-block-size: 0;
			font-size: var(--knead-type-body-size, 1rem);
			line-height: var(--knead-type-body-leading, 1.45);
		}
		[data-size='H'] {
			flex-direction: row;
			align-items: center;
			color: var(--knead-text-secondary, var(--knead-text-muted, inherit));
			font-size: var(--knead-type-meta-size, 0.8rem);
			font-variant-numeric: var(--knead-font-numeric, normal);
		}
	}
</style>
