<script lang="ts">
	import { Disclosure } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<Disclosure label="Shipping details" open>
		<p>Prints ship flat, in a card sleeve.</p>
	</Disclosure>
{:else}
	<State name="closed" wide>
		<Disclosure label="Shipping details">
			<p>Prints ship flat, in a card sleeve.</p>
		</Disclosure>
	</State>
	<State name="open" wide>
		<Disclosure label="Care" open>
			<p>Keep prints out of direct sun.</p>
		</Disclosure>
	</State>
{/if}
