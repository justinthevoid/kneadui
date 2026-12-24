<script lang="ts">
	import { TaskPanel } from '@kneadui/core';
	import { Button } from '@kneadui/core/button';
	import { StatusBadge } from '@kneadui/core/status-badge';

	let started = $state(false);
</script>

<TaskPanel
	eyebrow="Catalogue"
	title="Write the captions"
	description="Twelve pictures, one line each."
>
	{#snippet status()}
		<StatusBadge
			label={started ? 'Working' : 'Not started'}
			tone={started ? 'working' : 'neutral'}
		/>
	{/snippet}
	<p>The captions come to you for a check before anything is printed.</p>
	{#snippet actions()}
		<Button onclick={() => (started = !started)}>{started ? 'Stop' : 'Start'}</Button>
	{/snippet}
</TaskPanel>
