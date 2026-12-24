<script lang="ts">
	import { Switch, type Outcome } from '@kneadui/core';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();

	let outcome = $state<Outcome<boolean>>({ status: 'confirmed', value: false });
</script>

{#if preview}
	<Switch
		label="Notifications"
		outcome={{ status: 'confirmed', value: true }}
		onchange={() => {}}
	/>
{:else}
	<State name="confirmed" wide
		><Switch
			label="Notifications"
			{outcome}
			onchange={(value) => (outcome = { status: 'confirmed', value })}
		/></State
	>

	<State name="pending" wide
		><Switch
			label="Notifications"
			outcome={{ status: 'pending', previous: false, proposed: true }}
			onchange={() => {}}
		/></State
	>
	<State name="failed" wide
		><Switch
			label="Notifications"
			outcome={{ status: 'failed', previous: false, reason: 'Could not save' }}
			onchange={() => {}}
		/></State
	>
	<State name="unknown" wide
		><Switch
			label="Notifications"
			outcome={{ status: 'pending', proposed: true }}
			onchange={() => {}}
		/></State
	>
	<State name="disabled" wide
		><Switch
			label="Notifications"
			outcome={{ status: 'confirmed', value: false }}
			disabled
		/></State
	>
{/if}
