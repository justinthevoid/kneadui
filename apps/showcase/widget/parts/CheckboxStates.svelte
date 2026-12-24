<script lang="ts">
	import { Checkbox, type Outcome } from '@kneadui/core';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();

	let outcome = $state<Outcome<boolean | 'mixed'>>({ status: 'confirmed', value: false });
</script>

{#if preview}
	<Checkbox label="Keep draft" outcome={{ status: 'confirmed', value: true }} onchange={() => {}} />
{:else}
	<State name="confirmed" wide
		><Checkbox
			label="Keep draft"
			{outcome}
			onchange={(value) => (outcome = { status: 'confirmed', value })}
		/></State
	>
	<State name="mixed" wide
		><Checkbox
			label="Keep draft"
			outcome={{ status: 'confirmed', value: 'mixed' }}
			onchange={() => {}}
		/></State
	>
	<State name="pending" wide
		><Checkbox
			label="Keep draft"
			outcome={{ status: 'pending', previous: false, proposed: true }}
			onchange={() => {}}
		/></State
	>
	<State name="failed" wide
		><Checkbox
			label="Keep draft"
			outcome={{ status: 'failed', previous: false, reason: 'Could not save' }}
			onchange={() => {}}
		/></State
	>

	<State name="disabled" wide
		><Checkbox label="Keep draft" outcome={{ status: 'confirmed', value: false }} disabled /></State
	>
	<State name="inline" wide
		><Checkbox
			layout="inline"
			label="Keep draft"
			{outcome}
			onchange={(value) => (outcome = { status: 'confirmed', value })}
		/></State
	>
	<State name="inline pending" wide
		><Checkbox
			layout="inline"
			label="Keep draft"
			outcome={{ status: 'pending', previous: false, proposed: true }}
			onchange={() => {}}
		/></State
	>
{/if}
