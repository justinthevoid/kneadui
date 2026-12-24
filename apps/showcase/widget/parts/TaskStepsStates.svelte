<script lang="ts">
	import { TaskSteps } from '@kneadui/core';
	import { firstStep, lastStep, midway } from '../fixtures.ts';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<TaskSteps steps={midway} />
{:else}
	<State name="first step" wide><TaskSteps steps={firstStep} label="Progress, starting" /></State>
	<State name="midway" wide><TaskSteps steps={midway} label="Progress, midway" /></State>
	<State name="last step" wide><TaskSteps steps={lastStep} label="Progress, reviewing" /></State>
	<State name="held" wide
		><TaskSteps
			steps={[]}
			operationSteps={[
				{ id: 'review', label: 'Review prompt', state: 'held', detail: 'Awaiting approval' }
			]}
		/></State
	>
	<State name="failed" wide
		><TaskSteps
			steps={[]}
			operationSteps={[{ id: 'render', label: 'Render shot', state: 'failed' }]}
		/></State
	>
	<State name="cancelled" wide
		><TaskSteps
			steps={[]}
			operationSteps={[{ id: 'export', label: 'Export result', state: 'cancelled' }]}
		/></State
	>
{/if}
