<script lang="ts">
	import { Number, type Outcome } from '@kneadui/core/number';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
	let outcome = $state<Outcome<number>>({ status: 'confirmed', value: 1200 });
</script>

{#if preview}
	<Number outcome={{ status: 'confirmed', value: 1200 }} size="l" />
{:else}
	<State name="confirmed">
		<Number {outcome} label="Images rendered" size="l" />
		<button
			type="button"
			disabled={outcome.status !== 'confirmed' || outcome.value === 1450}
			onclick={() => {
				if (outcome.status === 'confirmed')
					outcome = { status: 'pending', previous: outcome.value, proposed: 1450 };
			}}>Request</button
		>
		<button
			type="button"
			disabled={outcome.status !== 'pending'}
			onclick={() => {
				if (outcome.status === 'pending' && outcome.proposed !== undefined)
					outcome = { status: 'confirmed', value: outcome.proposed };
			}}>Confirm fixture</button
		>
		<button type="button" onclick={() => (outcome = { status: 'confirmed', value: 1200 })}
			>Reset fixture</button
		>
	</State>
	<State name="pending">
		<Number outcome={{ status: 'pending', previous: 1200, proposed: 1450 }} size="m" />
	</State>
	<State name="failed">
		<Number outcome={{ status: 'failed', previous: 1200, reason: 'Connection lost' }} size="m" />
	</State>
	<State name="unknown">
		<Number outcome={{ status: 'pending' }} size="m" />
	</State>
{/if}
