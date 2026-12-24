<script lang="ts">
	import { onMount } from 'svelte';
	import {
		ThemeProvider,
		Button,
		SegmentedControl,
		Tabs,
		Meter,
		Dialog,
		BottomSheet,
		TextField,
		Chip,
		Skeleton,
		type KneadBrand,
		type KneadHost
	} from '@kneadui/core';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	let brand = $state<KneadBrand>('linen');
	let host = $state<KneadHost>('standalone');
	let dark = $state(false);
	let range = $state('day');
	let tab = $state('overview');
	let manualTab = $state('cpu');
	let used = $state(62);
	let query = $state('');
	let hostname = $state('');
	let filters = $state<string[]>(['online']);
	let tags = $state(['backup', 'media', 'dev']);
	let busy = $state(false);
	let loading = $state(true);
	let dialogOpen = $state(false);
	let sheetOpen = $state(false);
	let lockedOpen = $state(false);
	let lastClose = $state('none');
	let confirmations = $state(0);

	const hostnameError = $derived(
		hostname && !/^[a-z0-9-]+$/i.test(hostname)
			? 'Use letters, numbers and hyphens only.'
			: undefined
	);
</script>

<svelte:head><title>Controls and overlays — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Controls, fields and overlays.</h1>
	<p>Built-package examples with fictional values. Nothing here connects to a device or service.</p>
	<div class="settings" aria-label="Preview settings" role="group">
		<Button onclick={() => (dark = !dark)}>Toggle color mode</Button>
		<Button onclick={() => (brand = brand === 'linen' ? 'iris' : 'linen')}>Toggle brand</Button>
		<Button onclick={() => (host = host === 'standalone' ? 'chatgpt' : 'standalone')}
			>Toggle host profile</Button
		>
	</div>

	<ThemeProvider {brand} {host} mode={dark ? 'dark' : 'light'} motion="system">
		<div class="example" data-example="controls">
			<section aria-labelledby="segmented-heading">
				<h2 id="segmented-heading">Segmented control</h2>
				<SegmentedControl
					label="Time range"
					options={[
						{ value: 'hour', label: 'Hour' },
						{ value: 'day', label: 'Day' },
						{ value: 'week', label: 'Week' },
						{ value: 'year', label: 'Year', disabled: true }
					]}
					bind:value={range}
				/>
				<p class="readout" data-testid="range">Range: {range}</p>
			</section>

			<section aria-labelledby="tabs-heading">
				<h2 id="tabs-heading">Tabs</h2>
				<div data-testid="auto-tabs">
					<Tabs
						label="Device sections"
						tabs={[
							{ id: 'overview', label: 'Overview' },
							{ id: 'logs', label: 'Logs' },
							{ id: 'archived', label: 'Archived', disabled: true },
							{ id: 'files', label: 'Files' }
						]}
						bind:value={tab}
					>
						{#snippet panel(item)}<p>{item.label} panel for a fictional device.</p>{/snippet}
					</Tabs>
				</div>
				<div data-testid="manual-tabs">
					<Tabs
						label="Metric"
						variant="line"
						activation="manual"
						tabs={[
							{ id: 'cpu', label: 'CPU' },
							{ id: 'memory', label: 'Memory' },
							{ id: 'disk', label: 'Disk' }
						]}
						bind:value={manualTab}
					>
						{#snippet panel(item)}<p>{item.label} trend placeholder.</p>{/snippet}
					</Tabs>
				</div>
			</section>

			<section aria-labelledby="meter-heading">
				<h2 id="meter-heading">Meter</h2>
				<div data-testid="drive-meter">
					<Meter
						label="Drive C:"
						value={used}
						low={70}
						high={90}
						optimum={0}
						valueText={`${used}% used`}
						description={`${100 - used} GB free of 100 GB`}
					/>
				</div>
				<div class="row">
					<Button size="sm" onclick={() => (used = 62)}>62%</Button>
					<Button size="sm" onclick={() => (used = 82)}>82%</Button>
					<Button size="sm" onclick={() => (used = 96)}>96%</Button>
				</div>
				<div data-testid="transfer-progress">
					<Meter label="Copying photos.zip" kind="progress" value={40} valueText="40 of 100 MB" />
				</div>
				<div data-testid="indeterminate-progress">
					<Meter label="Waiting for the device" kind="progress" size="sm" />
				</div>
			</section>

			<section aria-labelledby="fields-heading">
				<h2 id="fields-heading">Text fields</h2>
				<TextField
					label="Search devices"
					variant="search"
					placeholder="Name or IP"
					bind:value={query}
				/>
				<p class="readout" data-testid="query">Query: {query || '(empty)'}</p>
				<TextField
					label="Hostname"
					description="Shown in the device list."
					error={hostnameError}
					bind:value={hostname}
				>
					{#snippet suffix()}.local{/snippet}
				</TextField>
				<TextField label="Share address" class="mono" value="files.example.ts.net/files" readonly>
					{#snippet prefix()}https://{/snippet}
				</TextField>
			</section>

			<section aria-labelledby="chips-heading">
				<h2 id="chips-heading">Chips</h2>
				<div class="row" role="group" aria-label="Status filters">
					{#each ['online', 'offline', 'sleeping'] as filter (filter)}
						<Chip
							label={filter}
							selected={filters.includes(filter)}
							onselect={(next) =>
								(filters = next ? [...filters, filter] : filters.filter((f) => f !== filter))}
						/>
					{/each}
				</div>
				<div class="row" data-testid="tags">
					{#each tags as tag (tag)}
						<Chip label={tag} onremove={() => (tags = tags.filter((t) => t !== tag))} />
					{/each}
				</div>
				<div class="row">
					<Chip label="Static · degraded">
						{#snippet marker()}<span class="diamond" aria-hidden="true"></span>{/snippet}
					</Chip>
				</div>
			</section>

			<section aria-labelledby="skeleton-heading">
				<h2 id="skeleton-heading">Skeleton</h2>
				<Button size="sm" onclick={() => (loading = !loading)}>Toggle loading</Button>
				{#if loading}
					<div class="row skeletons">
						<Skeleton variant="circle" />
						<div class="grow"><Skeleton lines={3} label="Loading device details" /></div>
					</div>
					<Skeleton variant="block" height="4rem" />
				{:else}
					<p>Device details loaded.</p>
				{/if}
			</section>

			<section aria-labelledby="busy-heading">
				<h2 id="busy-heading">Busy button</h2>
				<div class="row">
					<Button variant="primary" {busy} onclick={() => (busy = !busy)}>Restart service</Button>
					<Button {busy} onclick={() => (busy = !busy)}>Secondary action</Button>
				</div>
			</section>

			<section aria-labelledby="overlay-heading">
				<h2 id="overlay-heading">Dialog and sheet</h2>
				<div class="row">
					<Button onclick={() => (dialogOpen = true)}>Open dialog</Button>
					<Button onclick={() => (sheetOpen = true)}>Open sheet</Button>
					<Button onclick={() => (lockedOpen = true)}>Open required dialog</Button>
				</div>
				<p class="readout" data-testid="last-close">Last close: {lastClose}</p>
				<p class="readout" data-testid="confirmations">Confirmed: {confirmations}</p>
				<Dialog
					bind:open={dialogOpen}
					title="Restart fixture service?"
					description="This fictional service restarts in a few seconds."
					onclose={(reason) => (lastClose = reason)}
				>
					<p class="mono">svc-fixture · port 8080</p>
					<TextField label="Reason" />
					{#snippet actions()}
						<Button onclick={() => (dialogOpen = false)}>Cancel</Button>
						<Button
							variant="primary"
							onclick={() => {
								confirmations += 1;
								dialogOpen = false;
							}}>Restart</Button
						>
					{/snippet}
				</Dialog>
				<BottomSheet
					bind:open={sheetOpen}
					title="Device actions"
					onclose={(reason) => (lastClose = reason)}
				>
					<div class="sheet-actions">
						<Button onclick={() => (sheetOpen = false)}>Wake</Button>
						<Button onclick={() => (sheetOpen = false)}>Copy address</Button>
					</div>
				</BottomSheet>
				<Dialog
					bind:open={lockedOpen}
					title="Choose before continuing"
					dismissible={false}
					onclose={(reason) => (lastClose = reason)}
				>
					<p>This dialog needs an explicit choice.</p>
					{#snippet actions()}
						<Button variant="primary" onclick={() => (lockedOpen = false)}>Done</Button>
					{/snippet}
				</Dialog>
			</section>
		</div>
	</ThemeProvider>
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
	.example {
		display: grid;
		gap: 2rem;
		margin-top: 1rem;
		padding: clamp(1rem, 4vw, 2rem);
		border-radius: 1rem;
		background: var(--knead-bg);
		color: var(--knead-text);
	}
	section {
		display: grid;
		gap: 0.85rem;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: 1.05rem;
	}
	.readout {
		margin: 0;
		font-size: 0.85rem;
		color: var(--knead-text-muted);
	}
	.mono,
	:global(.mono input) {
		font-family: var(--knead-font-mono);
	}
	.skeletons {
		flex-wrap: nowrap;
	}
	.grow {
		flex: 1;
		min-width: 0;
	}
	.diamond {
		display: inline-block;
		width: 0.5rem;
		height: 0.5rem;
		transform: rotate(45deg);
		background: currentColor;
	}
	.sheet-actions {
		display: grid;
		gap: 0.5rem;
	}
</style>
