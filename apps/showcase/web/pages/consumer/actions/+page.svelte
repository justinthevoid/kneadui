<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		Button as RootButton,
		StatusBadge as RootStatus,
		ThemeProvider,
		ResultReceipt,
		type StatusState
	} from '@kneadui/core';
	import { Button } from '@kneadui/core/button';
	import { StatusBadge } from '@kneadui/core/status-badge';
	import { Tooltip } from '@kneadui/core/tooltip';
	import Copy from '@lucide/svelte/icons/copy';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Info from '@lucide/svelte/icons/info';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	const brand = params.get('brand') === 'iris' ? 'iris' : 'linen';
	const host = params.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(host) ? createHostStub(host) : undefined;
	if (stub) setKneadHost(stub.port);
	let ready = $state(false);
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
	let presses = $state(0);
	let submits = $state(0);
	let reportedState = $state<StatusState>('pending');
	let busy = $state(false);
	let syncState = $state<StatusState | null>(null);
	let lateState = $state<StatusState | null | undefined>();
	let lateMounted = $state(true);
	let disabled = $state(false);
	const states: readonly StatusState[] = ['saved', 'pending', 'offline', 'error', 'live'];
	const labels: Record<StatusState, string> = {
		saved: 'Saved',
		pending: 'Pending',
		offline: 'Offline',
		error: 'Error',
		live: 'Live'
	};
</script>

<svelte:head><title>Actions and status — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<h1>Button and StatusBadge</h1>
	<p data-testid="exports">Same exports: {RootButton === Button && RootStatus === StatusBadge}</p>
	<ThemeProvider {mode} {brand} motion="none">
		<div class="example">
			<section aria-label="Actions">
				<Button variant="primary">Primary</Button>
				<Button variant="secondary">Secondary</Button>
				<Button variant="ghost" {busy} {disabled}>Ghost</Button>
				<Button variant="quiet" {busy} {disabled}>Quiet</Button>
				<Button variant="danger" icon={Trash2} {busy} {disabled} onclick={() => presses++}
					>Remove item</Button
				>
				<Button iconOnly icon={Copy} label="Copy item" onclick={() => presses++} />
				<Button iconOnly aria-label="Legacy icon" onclick={() => presses++}
					><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"
						><circle cx="8" cy="8" r="5" fill="currentColor" /></svg
					></Button
				>
				<Button iconOnly icon={Copy} label="Fallback name" aria-label="" />
				<Button icon={Copy} label="Named icon action" />
				<Button aria-label={null} aria-labelledby={null}>Native nullable name</Button>
				<span id="external-name">External name</span>
				<Button iconOnly icon={Info} aria-labelledby="external-name" />
				<Tooltip
					label="Help action"
					text="More detail about the action."
					iconOnly
					onclick={() => presses++}
				>
					{#snippet trigger()}<Info aria-hidden="true" size={18} />{/snippet}
				</Tooltip>
				<Button onclick={() => (busy = !busy)}>Toggle busy</Button>
				<Button onclick={() => (disabled = !disabled)}>Toggle disabled</Button>
				<p data-testid="presses">{presses}</p>
			</section>
			<form
				onsubmit={(event) => {
					event.preventDefault();
					submits++;
				}}
			>
				<Button variant="quiet">Preview form</Button>
				<Button variant="danger" type="submit">Submit form</Button>
				<p data-testid="submits">{submits}</p>
			</form>
			<section aria-label="Reported states">
				{#each states as item (item)}
					<StatusBadge label={labels[item]} state={item} />
				{/each}
				<StatusBadge label="Legacy status" tone="warning" />
				<StatusBadge label="Legacy error" tone="error" />
			</section>
			<section aria-label="Legacy operation receipt">
				<ResultReceipt outcome="pending" summary="Awaiting the fixture result." />
			</section>
			<section aria-label="Stable status transition">
				<StatusBadge label="Sync" state={syncState} />
				<Button onclick={() => (syncState = 'pending')}>Report sync pending</Button>
				<Button onclick={() => (syncState = 'error')}>Report sync error</Button>
			</section>
			<section aria-label="First late report">
				{#if lateMounted}<StatusBadge label="Late sync" state={lateState} />{/if}
				<Button onclick={() => (lateState = 'pending')}>Report late pending</Button>
				<Button onclick={() => (lateState = 'saved')}>Report late saved</Button>
				<Button onclick={() => (lateState = undefined)}>Withdraw late report</Button>
				<Button onclick={() => (lateState = null)}>Prepare late channel</Button>
				<Button onclick={() => (lateMounted = !lateMounted)}>Toggle late badge</Button>
			</section>
			<section aria-label="State transition">
				<StatusBadge label={labels[reportedState]} state={reportedState} />
				<Button variant="primary" onclick={() => presses++}>Request action</Button>
				<Button onclick={() => (reportedState = 'saved')}>Receive saved result</Button>
				<Button onclick={() => (reportedState = 'error')}>Receive error result</Button>
			</section>
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 50rem;
			margin: 1rem auto;
			padding: 1rem;
			font-family: system-ui;
		}
		.example {
			display: grid;
			gap: var(--knead-space-4);
			padding: var(--knead-space-4);
			color: var(--knead-text);
			background: var(--knead-bg);
			min-inline-size: 0;
		}
		section,
		form {
			display: flex;
			gap: var(--knead-space-3);
			align-items: center;
			flex-wrap: wrap;
			min-inline-size: 0;
		}
	}
</style>
