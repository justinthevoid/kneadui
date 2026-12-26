<script lang="ts">
	import { Button, Card, Popover } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import type { McpAppsConnection } from '@kneadui/host';
	import HostReadout from './HostReadout.svelte';

	let {
		connection,
		presses,
		onpresses,
		ondraft,
		draftOutcome,
		measured
	}: {
		connection: McpAppsConnection;
		/** The press count; the showcase owns it, so a restore never waits on this tab. */
		presses: number;
		onpresses: (count: number) => void;
		ondraft: () => void;
		draftOutcome: string;
		/** The showcase root's own size, for the readout. */
		measured: { width: number; height: number };
	} = $props();

	const port = useKneadHost();
</script>

<!-- The tracer, the popover and the readout: what the host reports, in columns where wide. -->
<div class="host-view">
	<div class="column">
		<Card title="Knead showcase" meta="Card and Button from @kneadui/core, inside the host">
			<p>
				This frame is Knead's tracer: today's parts, served by Knead's own MCP server, reading the
				host through Knead's host port.
			</p>
			<p class="presses" aria-live="polite">Pressed {presses} {presses === 1 ? 'time' : 'times'}</p>
			<div class="draft">
				{#if port.can('draftMessage')}
					<Button variant="secondary" onclick={ondraft}>Draft a message</Button>
				{:else}
					<p>This host offers no drafts.</p>
				{/if}
				<p class="draft-outcome" aria-live="polite" data-field="draft-outcome">{draftOutcome}</p>
			</div>
			{#snippet actions()}
				<Button variant="primary" onclick={() => onpresses(presses + 1)}>Press me</Button>
				<Button variant="secondary" onclick={() => onpresses(0)}>Reset</Button>
				<Button variant="quiet" disabled>Quiet</Button>
			{/snippet}
		</Card>

		<Card title="Popover" meta="Popover from @kneadui/core, where this host allows it">
			<Popover label="Show the popover" title="A Knead popover">
				<p data-field="popover-placement">
					{port.can('floatingPanels')
						? 'This host allows floating panels, so it floats over the frame.'
						: "This view can't hold floating panels, so it sits inline after its button."}
				</p>
			</Popover>
		</Card>
	</div>

	<div class="column">
		<HostReadout {connection} {measured} />
	</div>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. This tab scrolls within
	   itself where the frame is too short, ending above the host's inset like the board. */
	.host-view {
		display: grid;
		flex: 1;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		align-content: start;
		align-items: start;
		gap: var(--knead-space-4, 1rem);
		min-block-size: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	.column {
		display: grid;
		gap: var(--knead-space-4, 1rem);
		min-inline-size: 0;
	}

	.presses {
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
	}

	.draft {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--knead-space-2, 0.5rem) var(--knead-space-3, 0.75rem);
	}

	.draft p {
		margin: 0;
	}

	.draft-outcome {
		color: var(--knead-text-secondary, GrayText);
	}
</style>
