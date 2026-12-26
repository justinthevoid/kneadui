<script lang="ts">
	import { Button, Dialog, type Outcome } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import Note from './Note.svelte';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
	const port = useKneadHost();
	let floats = $derived(port.can('floatingPanels'));
	let medium = $state(false);
	let small = $state(false);
	let withActions = $state(false);
	let confirmation = $state(false);
	let page = $state(false);
	let pageTile = $state<HTMLElement>();
	let outcome = $state.raw<Outcome | undefined>();
</script>

{#if preview}
	<Button>Open a dialog</Button>
{:else}
	{#if !floats}<Note data-field="dialog-fallback"
			>This view can't hold floating panels. Dialogs open inline here.</Note
		>{/if}
	<State name="medium">
		<Button onclick={() => (medium = true)}>Open a medium dialog</Button>
		<Dialog bind:open={medium} title="A medium dialog" description="Medium is the default size.">
			<p>A dialog asks for attention before the page goes on. Escape closes it.</p>
		</Dialog>
	</State>
	<State name="small">
		<Button onclick={() => (small = true)}>Open a small dialog</Button>
		<Dialog bind:open={small} title="A small dialog" size="sm"
			><p>A short question fits a small dialog.</p></Dialog
		>
	</State>
	<State name="with actions">
		<Button onclick={() => (withActions = true)}>Open a dialog with actions</Button>
		<Dialog bind:open={withActions} title="Keep the draft?">
			<p>The draft stays here until it is sent. Nothing is sent from this gallery.</p>
			{#snippet actions()}
				<Button variant="quiet" onclick={() => (withActions = false)}>Cancel</Button>
				<Button variant="primary" onclick={() => (withActions = false)}>Keep it</Button>
			{/snippet}
		</Dialog>
	</State>
	<State name="page from its opener">
		<div bind:this={pageTile}>
			<Button onclick={() => (page = true)}>Open a page-size dialog</Button>
		</div>
		<Dialog
			bind:open={page}
			title="A page-size dialog"
			description="It grows from the button and goes back to it."
			size="page"
			origin={() => pageTile}
		>
			<p>
				Page size suits a whole view, such as a board tile's detail. It stays above what the host
				covers, and its content scrolls inside.
			</p>
		</Dialog>
	</State>
	<State name="confirm outcome">
		<Button
			onclick={() => {
				outcome = undefined;
				confirmation = true;
			}}>Open confirmation</Button
		>
		<Dialog
			bind:open={confirmation}
			variant="confirm"
			title="Apply fixture change?"
			{outcome}
			onconfirm={() => (outcome = { status: 'pending', message: 'Waiting for fixture owner…' })}
		>
			<p>No real operation is performed here.</p>
			{#if outcome?.status === 'pending'}
				<Button
					onclick={() => (outcome = { status: 'failed', reason: 'Fixture refused the change.' })}
					>Simulate failure</Button
				>
				<Button onclick={() => (outcome = { status: 'confirmed' })}>Simulate confirmation</Button>
			{/if}
		</Dialog>
	</State>
{/if}
