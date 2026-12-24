<script lang="ts">
	import { mount, onMount, unmount, untrack } from 'svelte';
	import {
		BottomSheet,
		Button,
		Chip,
		Dialog,
		Disclosure,
		Meter,
		SegmentedControl,
		Skeleton,
		Tabs,
		ThemeProvider,
		type MotionPreference
	} from '@kneadui/core';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import MotionFixtures from './MotionFixtures.svelte';
	import Borrower from './Borrower.svelte';

	let { url }: { url: URL } = $props();
	const lifecycleOnly = untrack(() => url.searchParams.get('lifecycle') === '1');
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	let preference = $state<MotionPreference>('system');
	let enginesMounted = $state(true);
	let partsMounted = $state(true);
	let busy = $state(false);
	let chipOn = $state(false);
	let range = $state('day');
	let tab = $state('overview');
	let used = $state(20);
	let indeterminate = $state(false);
	let loading = $state(false);
	let dialogOpen = $state(false);
	let sheetOpen = $state(false);
	let borrowedBox = $state<HTMLElement>();
	let borrowerMounted = $state(true);
	// The latest Borrower's animate function; it stays callable after that Borrower unmounts.
	let borrow: ((x: number) => void) | undefined;
	let nestedHolder = $state<HTMLElement>();

	// A separately mounted root inside the provider's element: no provider context, so only the
	// element ceiling (the provider's data-motion) restricts it.
	$effect(() => {
		if (!enginesMounted || !nestedHolder) return;
		const fixtures = mount(MotionFixtures, {
			target: nestedHolder,
			props: { scope: 'nested' }
		});
		return () => {
			unmount(fixtures);
		};
	});
</script>

<svelte:head><title>Motion policy — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>One motion policy.</h1>
	<p>
		Built-package fixtures for core's motion module. Every part and engine below animates only while
		the policy is full, and settles at its latest state when the policy tightens.
	</p>
	<div class="settings" role="group" aria-label="Fixture settings">
		<label for="motion-preference">Motion preference</label>
		<select id="motion-preference" bind:value={preference}>
			<option value="system">System</option>
			<option value="reduced">Reduced</option>
			<option value="none">None</option>
		</select>
		<button
			type="button"
			data-testid="engines-toggle"
			onclick={() => (enginesMounted = !enginesMounted)}
			>{enginesMounted ? 'Unmount' : 'Mount'} the engine fixtures</button
		>
		<button type="button" data-testid="parts-toggle" onclick={() => (partsMounted = !partsMounted)}
			>{partsMounted ? 'Unmount' : 'Mount'} the meter and disclosure</button
		>
	</div>

	{#if lifecycleOnly}
		{#if enginesMounted}<MotionFixtures scope="nested" />{/if}
	{:else}
		<section class="example" data-testid="provided" aria-label="Inside a ThemeProvider">
			<ThemeProvider motion={preference} mode="light">
				<div class="parts">
					<div class="row">
						<Button data-testid="press">Press and hold</Button>
						<Button variant="primary" {busy} data-testid="busy" onclick={() => (busy = !busy)}
							>Toggle busy</Button
						>
						<span data-testid="chip"
							><Chip label="Online" selected={chipOn} onselect={(next) => (chipOn = next)} /></span
						>
					</div>
					<div data-testid="segmented">
						<SegmentedControl
							label="Time range"
							options={[
								{ value: 'hour', label: 'Hour' },
								{ value: 'day', label: 'Day' },
								{ value: 'week', label: 'Week' }
							]}
							bind:value={range}
						/>
					</div>
					<div data-testid="tabs">
						<Tabs
							label="Sections"
							tabs={[
								{ id: 'overview', label: 'Overview' },
								{ id: 'logs', label: 'Logs' }
							]}
							bind:value={tab}
						>
							{#snippet panel(item)}<p>{item.label} panel.</p>{/snippet}
						</Tabs>
					</div>
					<div class="row">
						<Button
							size="sm"
							data-testid="meter-toggle"
							onclick={() => (used = used === 20 ? 90 : 20)}>Change the meter</Button
						>
						<Button
							size="sm"
							data-testid="indeterminate-toggle"
							onclick={() => (indeterminate = !indeterminate)}>Toggle indeterminate</Button
						>
						<Button size="sm" data-testid="skeleton-toggle" onclick={() => (loading = !loading)}
							>Toggle loading</Button
						>
					</div>
					{#if partsMounted}
						<div data-testid="meter">
							<Meter label="Drive" value={used} valueText={`${used}% used`} />
						</div>
					{/if}
					<div data-testid="progress">
						<Meter label="Sync" kind="progress" value={indeterminate ? undefined : 40} />
					</div>
					<div data-testid="skeleton">
						{#if loading}<Skeleton lines={2} label="Loading" />{:else}<p>Loaded.</p>{/if}
					</div>
					{#if partsMounted}
						<div data-testid="disclosure">
							<Disclosure label="Details">
								<p>Disclosure content.</p>
							</Disclosure>
						</div>
					{/if}
					<div class="row">
						<Button data-testid="dialog-open" onclick={() => (dialogOpen = true)}
							>Open dialog</Button
						>
						<Button data-testid="sheet-open" onclick={() => (sheetOpen = true)}>Open sheet</Button>
					</div>
					<Dialog bind:open={dialogOpen} title="Fixture dialog">
						<p>Nothing happens here.</p>
						{#snippet actions()}
							<Button onclick={() => (dialogOpen = false)}>Close</Button>
						{/snippet}
					</Dialog>
					<BottomSheet bind:open={sheetOpen} title="Fixture sheet">
						<Button onclick={() => (sheetOpen = false)}>Close</Button>
					</BottomSheet>
					{#if enginesMounted}<MotionFixtures scope="provided" />{/if}
					<section class="borrowed" aria-label="A box a child animates">
						<div class="row">
							<Button size="sm" data-testid="borrower-go" onclick={() => borrow?.(200)}
								>Child moves the box</Button
							>
							<Button
								size="sm"
								data-testid="borrower-toggle"
								onclick={() => (borrowerMounted = !borrowerMounted)}
								>{borrowerMounted ? 'Unmount' : 'Mount'} the child</Button
							>
							<Button size="sm" data-testid="borrower-late" onclick={() => borrow?.(100)}
								>Unmounted child moves it</Button
							>
						</div>
						<div class="stage">
							<div class="box" data-testid="borrowed-box" bind:this={borrowedBox}>Page's box</div>
						</div>
						{#if borrowerMounted && borrowedBox}
							<Borrower target={borrowedBox} onready={(go) => (borrow = go)} />
						{/if}
					</section>
					<div data-testid="nested-holder" bind:this={nestedHolder}></div>
				</div>
			</ThemeProvider>
		</section>

		<section class="island" data-testid="island" aria-label="An island with no provider">
			<h2>An island with no provider</h2>
			<p>
				These read the policy from <code>&lt;html data-knead-theme data-motion&gt;</code>, capped by
				the system.
			</p>
			<div data-testid="island-disclosure">
				<Disclosure label="Island details">
					<p>Island disclosure content.</p>
				</Disclosure>
			</div>
			{#if enginesMounted}<MotionFixtures scope="island" />{/if}
		</section>
	{/if}
</main>

<style>
	main {
		max-width: 55rem;
		margin: 2rem auto;
		padding: 1rem;
		font-family: system-ui;
		line-height: 1.6;
	}
	h1 {
		font-size: clamp(2rem, 5vw, 3rem);
		line-height: 1.12;
		letter-spacing: -0.04em;
	}
	.settings,
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
	}
	.settings select,
	.settings button {
		min-block-size: 2.75rem;
		font: inherit;
	}
	.example,
	.island {
		margin-top: 1rem;
		padding: clamp(1rem, 4vw, 2rem);
		border-radius: 1rem;
	}
	.example {
		background: #f1eee8;
	}
	.island {
		border: 1px solid #d2cbc0;
	}
	.borrowed {
		display: grid;
		gap: 0.5rem;
	}
	.stage {
		inline-size: 20rem;
		max-inline-size: 100%;
		block-size: 2.5rem;
		overflow: hidden;
	}
	.box {
		display: grid;
		place-items: center;
		inline-size: 5rem;
		block-size: 2.5rem;
		border-radius: 0.5rem;
		background: #684936;
		color: #fffaf5;
		font-size: 0.8rem;
	}
	/* Long part timings so the tests can interrupt them; a restriction still cancels them. */
	.parts {
		--knead-duration-fast: 1500ms;
		--knead-duration-normal: 1500ms;
		display: grid;
		gap: 1.25rem;
		padding: 1rem;
		border-radius: 0.75rem;
		background: var(--knead-bg);
		color: var(--knead-text);
	}
</style>
