<script lang="ts">
	import { NumberInput, type NumberInputDraft } from '@kneadui/core/number-input';

	let copies = $state('4');
	let error = $state<string>();

	// Typing is a draft. Your app decides what to keep when the edit is committed.
	function commit(draft: NumberInputDraft) {
		error = draft.valid ? undefined : 'Order between 1 and 50 copies.';
		if (draft.valid) copies = draft.raw;
	}
</script>

<NumberInput
	label="Copies"
	value={copies}
	min={1}
	max={50}
	required
	unit="prints"
	{error}
	oncommit={commit}
/>
<span>Ordering {copies}</span>
