<script lang="ts">
	import { Toast, type ToastRecord } from '@kneadui/core/toast';
	let records = $state.raw<readonly ToastRecord[]>([
		{ id: 'first', title: 'Shadow first', outcome: { status: 'pending' } },
		{ id: 'second', title: 'Shadow second', outcome: { status: 'pending' } }
	]);
</script>

<button type="button">Shadow origin</button>
<Toast
	inline
	label="Shadow notifications"
	{records}
	onDismiss={(id) => (records = records.filter((item) => item.id !== id))}
/>
