<script lang="ts">
	import { Button, Tooltip } from '@kneadui/core';
	import Copy from '@lucide/svelte/icons/copy';
	import State from './State.svelte';

	let favourite = $state(true);
	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<Button variant="primary">Save the draft</Button>
{:else}
	<State name="primary"><Button variant="primary">Primary</Button></State>
	<!-- The selected look sits beside the plain one, as a toggle and as the current page. -->
	<State name="secondary">
		<Button variant="secondary">Secondary</Button>
		<Button aria-pressed={favourite} onclick={() => (favourite = !favourite)}>Favourite</Button>
	</State>
	<State name="ghost"><Button variant="ghost">Ghost</Button></State>
	<State name="small"><Button size="sm">Small</Button></State>
	<State name="large"><Button size="lg">Large</Button></State>
	<State name="disabled"><Button variant="primary" disabled>Disabled</Button></State>
	<State name="busy"><Button variant="primary" busy>Saving</Button></State>
	<State name="quiet">
		<Button variant="quiet">Quiet</Button>
		<Button variant="quiet" aria-current="page">Current page</Button>
	</State>
	<State name="danger"><Button variant="danger">Delete</Button></State>
	<State name="icon only"><Button iconOnly icon={Copy} label="Copy" /></State>
	<State name="icon with hint"
		><Tooltip label="Copy" text="Copy the address." iconOnly
			>{#snippet trigger()}<Copy aria-hidden="true" size={18} />{/snippet}</Tooltip
		></State
	>
{/if}
