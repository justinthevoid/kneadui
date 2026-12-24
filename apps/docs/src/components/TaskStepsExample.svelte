<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { TaskSteps, type OperationStep } from '@kneadui/core/task-steps';

	let approved = $state(false);
	const steps = $derived<OperationStep[]>([
		{ id: 'write', label: 'Write', state: 'done' },
		approved
			? { id: 'check', label: 'Check', state: 'done' }
			: { id: 'check', label: 'Check', state: 'held', detail: 'Waiting for you' },
		{ id: 'print', label: 'Print', state: approved ? 'current' : 'upcoming' }
	]);
</script>

<!-- `operationSteps` replaces `steps`, which is still required. -->
<TaskSteps steps={[]} operationSteps={steps} label="Catalogue" />
<Button size="sm" onclick={() => (approved = !approved)}>
	{approved ? 'Hold it again' : 'Approve'}
</Button>
