<script lang="ts">
	import { Tooltip, Icon } from '@kneadui/core';
	import Info from '@lucide/svelte/icons/info';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();
	let shown = $state(true);
</script>

{#if preview}
	<Tooltip label="Information" text="More detail about this item." iconOnly>
		{#snippet trigger()}<Icon icon={Info} size={18} />{/snippet}
	</Tooltip>
{:else}
	<State name="icon action"
		><Tooltip label="Information" text="More detail about this item." iconOnly>
			{#snippet trigger()}<Icon icon={Info} size={18} />{/snippet}
		</Tooltip></State
	>
	<State name="text action"
		><Tooltip label="Details" text="Additional information." side="bottom" /></State
	>
	<State name="toggle"
		><Tooltip
			label="Show information"
			text="Shows the detail beside the item."
			iconOnly
			variant="quiet"
			aria-pressed={shown}
			onclick={() => (shown = !shown)}
		>
			{#snippet trigger()}<Icon icon={Info} size={18} />{/snippet}
		</Tooltip></State
	>
	<State name="disabled hint"
		><Tooltip label="Unavailable" text="Requires a selected item." disabled /></State
	>
	<State name="hidden disabled hint"
		><Tooltip
			label="Unavailable for now"
			text="Requires a saved item."
			disabled
			hideDisabledHint
		/></State
	>
{/if}
