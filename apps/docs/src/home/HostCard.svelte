<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Card } from '@kneadui/core/card';
	import { setKneadHost, useKneadHost } from '@kneadui/core/host';
	import { Menu, MenuItem } from '@kneadui/core/menu';
	import { createHostStub, type KneadHostStubName } from '@kneadui/host/stubs';

	let { name }: { name: KneadHostStubName } = $props();
	// svelte-ignore state_referenced_locally
	setKneadHost(createHostStub(name).port);
	const host = useKneadHost();

	let paper = $state('Matte');
	let asked = $state(false);
</script>

<Card title="Print order 218" headingLevel={3}>
	<p>40 sheets on {paper.toLowerCase()} paper, ready on Thursday.</p>
	<div class="actions">
		<Menu label={`Paper: ${paper}`}>
			{#each ['Matte', 'Gloss', 'Cotton'] as one (one)}
				<MenuItem checked={paper === one} onSelect={() => (paper = one)}>{one}</MenuItem>
			{/each}
		</Menu>
		{#if host.can('sendMessage')}
			<Button
				variant="primary"
				onclick={async () => (asked = (await host.sendMessage('Plan the next print run')).ok)}
			>
				Ask the chat to plan it
			</Button>
		{/if}
	</div>
	<p class="note" role="status">
		{#if asked}Sent to the chat.
		{:else if host.can('sendMessage')}This host takes messages, so the card offers to ask.
		{:else}No chat to ask here, so the card leaves that button out.{/if}
		{host.can('floatingPanels')
			? 'The menu floats over the page.'
			: 'Panels can’t float here, so the menu opens in the page.'}
	</p>
</Card>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		gap: 0.75rem;
		margin-block: 1rem;
	}
	.note {
		min-block-size: 4.4em;
		margin: 0;
		color: var(--knead-text-secondary);
		font-size: var(--knead-type-meta-size);
	}
</style>
