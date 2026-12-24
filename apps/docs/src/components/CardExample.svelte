<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Card } from '@kneadui/core/card';

	let fixed = $state(false);
</script>

<Card
	title="Order 1042"
	headingLevel={3}
	tone={fixed ? 'success' : 'warning'}
	toneLabel={fixed ? 'Ready' : 'Needs an address'}
	meta="Updated 9:41 AM"
>
	<p>{fixed ? 'It goes out with the next post.' : 'The street number is missing.'}</p>
	{#snippet actions()}
		<Button size="sm" onclick={() => (fixed = !fixed)}>
			{fixed ? 'Clear the address' : 'Add the address'}
		</Button>
	{/snippet}
</Card>
