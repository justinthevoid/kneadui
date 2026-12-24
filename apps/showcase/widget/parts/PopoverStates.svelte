<script lang="ts">
	import { Popover } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import Info from '@lucide/svelte/icons/info';
	import Note from './Note.svelte';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	const port = useKneadHost();
</script>

{#snippet note()}
	<p>A popover holds a short note or a few controls beside the button that opened it.</p>
{/snippet}

{#if preview}
	<Popover label="Show the popover">{@render note()}</Popover>
{:else}
	<Note data-field="popover-placement">
		{port.can('floatingPanels')
			? 'This host allows floating panels, so it floats over the panel.'
			: "This view can't hold floating panels, so it opens inline, after its button."}
	</Note>
	<State name="secondary trigger">
		<Popover label="Show the popover" title="A Knead popover">{@render note()}</Popover>
	</State>
	<State name="primary trigger">
		<Popover label="Show a primary popover" title="A primary popover" variant="primary">
			{@render note()}
		</Popover>
	</State>
	<State name="small trigger">
		<Popover label="Show a small popover" title="A small popover" size="sm">
			{@render note()}
		</Popover>
	</State>
	<State name="icon only">
		<Popover label="About popovers" iconOnly icon={Info} variant="quiet">
			{@render note()}
		</Popover>
	</State>
{/if}
