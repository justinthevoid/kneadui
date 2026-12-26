<script lang="ts">
	import { Card, Popover } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';

	let {
		open = $bindable(false),
		ref = $bindable(null)
	}: {
		/** Whether the popover is open; it starts closed and opens only when pressed. */
		open?: boolean;
		/** The popover's root element (its trigger inside). */
		ref?: HTMLElement | null;
	} = $props();

	const port = useKneadHost();
</script>

<Card title="Popover" meta="Knead's Popover, closed until you press it">
	<div class="popover">
		<Popover label="Show the popover" title="A Knead popover" bind:open bind:ref>
			<p>A popover holds a short note or a few controls beside the button that opened it.</p>
		</Popover>
		<p class="placement" data-field="popover-placement">
			{port.can('floatingPanels')
				? 'Here it floats over the card.'
				: "This view can't hold floating panels, so it opens inline, after its button."}
		</p>
	</div>
</Card>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.popover {
		display: grid;
		justify-items: start;
		gap: var(--knead-space-3, 0.75rem);
	}

	.placement {
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
	}
</style>
