<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { ResultReceipt, type ReceiptReport } from '@kneadui/core/result-receipt';

	let report = $state.raw<ReceiptReport>({ status: 'pending' });
	const checked = $derived(typeof report === 'object' && report.status === 'confirmed');
</script>

<!-- `report` decides what shows. `outcome` is the older form, and still required. -->
<ResultReceipt
	outcome="pending"
	{report}
	operationLabel="Order 1042"
	summary={checked ? 'The printer has all 24 files.' : 'Sent. Waiting for the printer to answer.'}
>
	{#snippet actions()}
		<Button
			size="sm"
			disabled={checked}
			onclick={() => (report = { status: 'confirmed', value: '24 files read back and matched' })}
			>Check again</Button
		>
	{/snippet}
</ResultReceipt>
