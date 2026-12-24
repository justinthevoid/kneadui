<script lang="ts">
	import type { Outcome } from '@kneadui/core';
	import { Select } from '@kneadui/core/select';

	const papers = [
		{ value: 'matte', label: 'Matte' },
		{ value: 'gloss', label: 'Gloss' },
		{ value: 'linen', label: 'Linen', disabled: true }
	];
	let paper = $state.raw<Outcome<string>>({ status: 'confirmed', value: 'matte' });

	// The field shows Matte until the save says otherwise.
	async function change(proposed: string) {
		const previous = paper.status === 'confirmed' ? paper.value : paper.previous;
		paper = { status: 'pending', previous, proposed };
		await new Promise((done) => setTimeout(done, 700));
		paper = { status: 'confirmed', value: proposed };
	}
</script>

<Select label="Paper" options={papers} outcome={paper} onchange={change} />
