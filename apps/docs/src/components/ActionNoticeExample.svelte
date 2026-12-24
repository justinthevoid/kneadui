<script lang="ts">
	import { ActionNotice } from '@kneadui/core/action-notice';
	import { Button } from '@kneadui/core/button';

	let connected = $state(false);
</script>

<ActionNotice
	tone={connected ? 'neutral' : 'warning'}
	title={connected ? 'The printer is back' : 'The printer is offline'}
	description={connected ? 'New orders print by themselves.' : 'Orders wait here until it is back.'}
>
	{#snippet actions()}
		<Button size="sm" onclick={() => (connected = !connected)}>
			{connected ? 'Disconnect' : 'Try again'}
		</Button>
	{/snippet}
</ActionNotice>
