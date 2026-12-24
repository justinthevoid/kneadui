<script lang="ts">
	import { RadioGroup } from '@kneadui/core/radio-group';

	const marks = [
		{ value: '1', label: 'Poor', number: 1 },
		{ value: '2', label: 'Fine', number: 2 },
		{ value: '3', label: 'Great', number: 3 }
	];
	let mark = $state<string>();
</script>

<RadioGroup
	label="How sharp is it?"
	options={marks}
	bind:value={mark}
	orientation="horizontal"
	layout="stacked"
	hideIndicator
	activation="manual"
/>
<span>{mark ? `Rated ${mark} of 3` : 'Not rated'}</span>
