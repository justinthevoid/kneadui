<script lang="ts">
	import { LiveActivity, type ActivityRecord } from '@kneadui/core/live-activity';
	import State from './State.svelte';
	import Wide from './Wide.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	const pending: ActivityRecord = {
		id: 'render',
		who: 'Atlas',
		what: 'Rendering clips',
		startedAt: 1,
		outcome: { status: 'pending' },
		progress: { done: 18, total: 40 },
		estimate: 'About two minutes remaining'
	};
	const awaiting: ActivityRecord = { ...pending, progress: { done: 40, total: 40 } };
	const failed: ActivityRecord = {
		...pending,
		outcome: { status: 'failed', reason: 'The adapter could not reach the render worker.' }
	};
	const confirmed: ActivityRecord = {
		...awaiting,
		outcome: { status: 'confirmed', message: 'All clips saved' }
	};
	const other: ActivityRecord = {
		...pending,
		id: 'export',
		who: 'Scribe',
		what: 'Exporting',
		startedAt: 2,
		progress: { percent: 32 }
	};
	const third: ActivityRecord = {
		...pending,
		id: 'index',
		who: 'Indexer',
		what: 'Updating library',
		startedAt: 3,
		progress: undefined
	};

	let result = $state.raw<readonly ActivityRecord[]>([]);
	let run = $state(0);
	function confirm() {
		run += 1;
		result = [{ ...confirmed, id: 'confirmed-' + run }];
	}
</script>

{#if preview}
	<Wide><LiveActivity records={[pending]} inline /></Wide>
{:else}
	<State name="running" wide>
		<LiveActivity records={[pending]} inline />
	</State>
	<State name="awaiting confirmation" wide>
		<LiveActivity records={[awaiting]} inline />
	</State>
	<State name="multiple" wide>
		<LiveActivity records={[pending, other, third]} inline />
	</State>
	<State name="failed" wide>
		<LiveActivity records={[failed]} inline />
	</State>
	<State name="confirmed" wide>
		<button type="button" onclick={confirm}>Show confirmed fixture</button>
		<LiveActivity records={result} inline />
	</State>
{/if}
