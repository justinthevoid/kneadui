<script lang="ts">
	import { Button, Card } from '@kneadui/core';
	import State from './State.svelte';
	import Wide from './Wide.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<Wide>
		<!-- Title and a short line: at DESIGN.md's card sizes a longer body overflows the tile. -->
		<Card title="Morning light" headingLevel={3}>Prints for home.</Card>
	</Wide>
{:else}
	<State name="plain" wide>
		<Card title="A plain card" meta="Updated just now" headingLevel={3}>
			<p>A card groups one thing's content with its actions.</p>
			{#snippet actions()}
				<Button variant="primary">Open</Button>
				<Button variant="quiet">Dismiss</Button>
			{/snippet}
		</Card>
	</State>
	<State name="tone" wide>
		<Card title="A card with a tone" tone="success" headingLevel={3}>
			<p>A tone tints the header, and its label says what it means.</p>
		</Card>
	</State>
	<State name="tinted" wide>
		<Card title="A tinted card" tone="info" tint="card" headingLevel={3}>
			<p>With a card tint the tone fills the whole card.</p>
		</Card>
	</State>
	<State name="resting" wide>
		<Card title="A resting card" elevation="resting" headingLevel={3}>
			<p>Resting sits close to the page, with the smallest shadow.</p>
		</Card>
	</State>
	<State name="floating" wide>
		<Card title="A floating card" elevation="floating" headingLevel={3}>
			<p>Floating lifts above what is around it.</p>
		</Card>
	</State>
{/if}
