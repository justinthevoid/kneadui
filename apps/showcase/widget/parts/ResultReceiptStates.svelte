<script lang="ts">
	import { ResultReceipt } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<ResultReceipt
		outcome="verified"
		summary="The print order was placed."
		verification="Seen in the order list"
	/>
{:else}
	<State name="pending" wide>
		<ResultReceipt outcome="pending" summary="Placing the print order." operationLabel="KN-0412" />
	</State>
	<State name="accepted" wide>
		<ResultReceipt outcome="accepted" summary="The shop took the order." operationLabel="KN-0412" />
	</State>
	<State name="verified" wide>
		<ResultReceipt
			outcome="verified"
			summary="The print order was placed."
			verification="Seen in the order list"
		/>
	</State>
	<State name="unknown" wide>
		<ResultReceipt outcome="unknown" summary="The shop didn't say whether it took the order." />
	</State>
	<State name="needs review" wide>
		<ResultReceipt
			outcome="needs_review"
			summary="The order is waiting for a person to check it."
		/>
	</State>
	<State name="rejected" wide>
		<ResultReceipt outcome="rejected" summary="The shop turned the order down." />
	</State>
	<State name="held" wide
		><ResultReceipt outcome="pending" report="held" summary="Waiting for review approval." /></State
	>
	<State name="failed" wide
		><ResultReceipt
			outcome="pending"
			report={{ status: 'failed', reason: 'Worker disconnected' }}
			summary="Rendering stopped."
		/></State
	>
	<State name="cancelled" wide
		><ResultReceipt
			outcome="pending"
			report="cancelled"
			summary="Cancellation was reported by the adapter."
		/></State
	>
{/if}
