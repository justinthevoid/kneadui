<script lang="ts">
	import { MetadataList, type MetadataListRow } from '@kneadui/core/metadata-list';

	const facts: readonly MetadataListRow[] = [
		{ id: 'width', label: 'Width', value: 4032, unit: 'px' },
		{ id: 'code', label: 'Order code', value: 'HB-1042', copyLabel: 'Copy order code' },
		{ id: 'note', label: 'Note', value: '' },
		{ id: 'lens', label: 'Lens' }
	];
	let said = $state('');

	// Your app copies, and says how it went.
	async function copy(row: MetadataListRow) {
		try {
			await navigator.clipboard.writeText(String(row.value));
			said = 'Copied';
		} catch {
			said = 'Copying isn’t allowed here. Select the code instead.';
		}
	}
</script>

<MetadataList rows={facts} oncopy={copy} />
<span role="status">{said}</span>
