<script lang="ts">
	import { NumberInput } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
	let value = $state('1024');
	let invalid = $state(false);
</script>

{#if preview}
	<NumberInput label="Width" value="1024" unit="px" step={16} stepButtons={false} />
{:else}
	<State name="step" wide>
		<NumberInput
			label="Canvas width"
			{value}
			unit="px"
			min={16}
			max={8192}
			step={16}
			oncommit={(next) => {
				if (next.kind === 'number' && next.valid) value = next.raw;
				invalid = !next.valid;
			}}
			error={invalid ? 'Use multiples of 16.' : undefined}
		/>
	</State>
	<State name="decimal" wide>
		<NumberInput label="Duration" value="0.3" min={0} step={0.1} unit="seconds" />
	</State>
	<State name="invalid" wide>
		<NumberInput
			label="Canvas height"
			value="1025"
			min={16}
			step={16}
			unit="px"
			error="Use multiples of 16."
		/>
	</State>
	<State name="read-only" wide>
		<NumberInput label="Seed" value="123456789" readonly stepButtons={false} />
	</State>
	<State name="disabled" wide>
		<NumberInput label="Samples" value="4" disabled />
	</State>
{/if}
