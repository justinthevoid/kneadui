<script lang="ts">
	import { Toast, type ToastRecord } from '@kneadui/core/toast';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();
	const pending: ToastRecord = {
		id: 'pending',
		title: 'Saving layout',
		outcome: { status: 'pending' },
		durationMs: null
	};
	const confirmed: ToastRecord = {
		id: 'confirmed',
		title: 'Home reset',
		outcome: { status: 'confirmed', message: 'Layout saved' },
		durationMs: null,
		action: { label: 'Undo' }
	};
	const failed: ToastRecord = {
		id: 'failed',
		title: 'Export',
		outcome: { status: 'failed', reason: 'Connection lost' }
	};
	let records = $state.raw<readonly ToastRecord[]>([pending]);
	let actionCount = $state(0);
	function dismiss(id: string) {
		records = records.filter((record) => record.id !== id);
	}
</script>

{#if preview}
	<Toast records={[pending]} inline onDismiss={() => {}} />
{:else}
	<State name="pending">
		<Toast {records} inline onDismiss={dismiss} onAction={() => actionCount++} />
		<button type="button" onclick={() => (records = [pending])}>Request</button>
		<button type="button" onclick={() => (records = [{ ...confirmed, id: pending.id }])}
			>Confirm fixture</button
		>
		<button type="button" onclick={() => (records = [{ ...failed, id: pending.id }])}
			>Fail fixture</button
		>
		<span>Undo intents: {actionCount}</span>
	</State>
	<State name="confirmed"
		><Toast records={[confirmed]} inline onDismiss={() => {}} onAction={() => {}} /></State
	>
	<State name="failed"><Toast records={[failed]} inline onDismiss={() => {}} /></State>
{/if}
