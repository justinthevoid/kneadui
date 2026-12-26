<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		name,
		wide = false,
		children
	}: {
		name: string;
		/** The sample takes the figure's whole width (a card, a field, a player). */
		wide?: boolean;
		children: Snippet;
	} = $props();
</script>

<!-- One of a part's states in its panel, named by its caption. -->
<figure class="state" data-state={name}>
	<figcaption>{name}</figcaption>
	<div class={['sample', wide && 'wide']}>{@render children()}</div>
</figure>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.state {
		display: grid;
		align-content: start;
		gap: var(--knead-space-2, 0.5rem);
		min-inline-size: 0;
		margin: 0;
		padding: var(--knead-space-3, 0.75rem);
		border: 1px solid var(--knead-border, GrayText);
		border-radius: var(--knead-radius-container, 1rem);
	}

	figcaption {
		color: var(--knead-text-secondary, GrayText);
		font-size: 0.8125rem;
	}

	.sample {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--knead-space-2, 0.5rem);
		min-inline-size: 0;
	}

	.wide {
		display: grid;
		align-items: stretch;
	}

	.sample > :global(*) {
		min-inline-size: 0;
	}
</style>
