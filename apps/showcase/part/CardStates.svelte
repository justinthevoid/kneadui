<script lang="ts">
	import { Button, Card } from '@kneadui/core';
</script>

<section class="cards" aria-labelledby="card-states-title">
	<header>
		<h2 id="card-states-title">Card</h2>
		<p class="meta">Knead's Card plain, with a tone, and tinted</p>
	</header>
	<Card title="A plain card" meta="Updated just now" headingLevel={3}>
		<p>A card groups one thing's content with its actions.</p>
		{#snippet actions()}
			<Button variant="primary">Open</Button>
			<Button variant="quiet">Dismiss</Button>
		{/snippet}
	</Card>
	<Card title="A card with a tone" tone="success" headingLevel={3}>
		<p>A tone tints the header, and its label says what it means.</p>
	</Card>
	<Card title="A tinted card" tone="info" tint="card" headingLevel={3}>
		<p>With <code>tint="card"</code> the tone fills the whole card.</p>
	</Card>
</section>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.cards {
		display: grid;
		gap: var(--knead-space-3, 0.75rem);
	}

	header {
		display: grid;
		gap: var(--knead-space-1, 0.25rem);
	}

	h2 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 650;
	}

	p {
		margin: 0;
	}

	.meta {
		color: var(--knead-text-secondary, GrayText);
	}
</style>
