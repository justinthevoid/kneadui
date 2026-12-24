<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Toast, type ToastRecord } from '@kneadui/core/toast';

	let records = $state.raw<readonly ToastRecord[]>([]);
	let undone = $state(false);
	const remove = (id: string) => (records = records.filter((record) => record.id !== id));

	function archive() {
		undone = false;
		records = [
			{
				id: 'archive',
				title: 'Album archived',
				outcome: { status: 'confirmed' },
				durationMs: null,
				action: { label: 'Undo' }
			}
		];
	}
</script>

<!-- `inline` keeps the stack here. Without it, it floats at the bottom of the screen. -->
<Button onclick={archive}>Archive album</Button>
<span>{undone ? 'Archive undone' : ''}</span>
<Toast
	{records}
	inline
	onDismiss={remove}
	onAction={(id) => {
		undone = true;
		remove(id);
	}}
/>
