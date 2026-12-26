<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		ThemeProvider,
		TrendCard as RootTrendCard,
		Sparkline as RootSparkline,
		type MotionPreference
	} from '@kneadui/core';
	import { TrendCard, type Outcome } from '@kneadui/core/trend-card';
	import { Sparkline } from '@kneadui/core/sparkline';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const host = params.get('host') ?? 'chatgpt';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(host) ? createHostStub(host, { report: { locale: 'en-US' } }) : undefined;
	if (stub) setKneadHost(stub.port);
	let motion = $state<MotionPreference>(
		params.get('motion') === 'none'
			? 'none'
			: params.get('motion') === 'reduced'
				? 'reduced'
				: 'system'
	);
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	let ready = $state(false);
	let outcome = $state.raw<Outcome<number>>({ status: 'confirmed', value: 1200 });
	let previous = $derived(outcome.status === 'confirmed' ? outcome.value : outcome.previous);
	let points = $state.raw<readonly number[]>(
		params.get('history') === 'empty' ? [] : [1000, 1100, 1050, 1200]
	);
	let standalone = $state.raw<readonly number[]>([]);
	let stale = $state(false);
	let tile = $state(false);
	let animate = $state(true);
	const format: Intl.NumberFormatOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>TrendCard — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>TrendCard and Sparkline</h1>
	<p data-testid="same-parts">
		Same parts: {TrendCard === RootTrendCard && Sparkline === RootSparkline}
	</p>
	<ThemeProvider {mode} {motion}>
		<section aria-label="Trend fixture">
			<TrendCard
				label="Confirmed renders"
				{outcome}
				value="Legacy fallback ignored"
				{format}
				suffix=" jobs"
				change="Up 12 from last week"
				extra="Recorded by adapter"
				{points}
				pointsLabel="Confirmed history"
				layout={tile ? 'tile' : 'row'}
				{stale}
			/>
			<div class="actions">
				<button onclick={() => (outcome = { status: 'pending', previous, proposed: 1450.5 })}
					>Request 1450</button
				>
				<button onclick={() => (outcome = { status: 'confirmed', value: 1450.5 })}
					>Confirm 1450</button
				>
				<button
					onclick={() => (outcome = { status: 'failed', previous, reason: 'Connection lost' })}
					>Fail request</button
				>
				<button onclick={() => (outcome = { status: 'pending', proposed: 1450.5 })}
					>Unknown pending</button
				>
				<button onclick={() => (outcome = { status: 'failed', reason: 'No observation' })}
					>Unknown failure</button
				>
				<button onclick={() => (outcome = { status: 'confirmed', value: 0 })}>Confirm zero</button>
				<button onclick={() => (outcome = { status: 'confirmed', value: NaN })}
					>Invalid value</button
				>
				<button onclick={() => (outcome = { status: 'confirmed', value: 1e20 })}
					>Confirm long</button
				>
				<button onclick={() => (points = [1000, 1020, 1300, 1450.5])}>Change history</button>
				<button onclick={() => (points = [])}>Clear trend history</button>
				<button onclick={() => (points = [NaN, Infinity])}>Invalid trend history</button>
				<button onclick={() => (stale = !stale)}>Toggle stale</button>
				<button onclick={() => (tile = !tile)}>Toggle tile</button>
				{#if stub}<button onclick={() => stub.update({ locale: 'de-DE' })}>German locale</button
					>{/if}
				<button onclick={() => (motion = 'none')}>Disable motion</button>
				<button onclick={() => (motion = 'system')}>Enable motion</button>
			</div>
		</section>
		<section aria-label="Legacy fixture">
			<TrendCard label="Legacy rating" value="4.7 of 5" change="Up 0.1" points={[3, 4, 4.7]} />
			<TrendCard label="Legacy stale" value="$1,284.00" points={[1200, 1284]} stale />
			<TrendCard
				label="Legacy empty"
				empty="Nothing from Stripe yet."
				points={[1, 2]}
				change="Ignore this"
			/>
		</section>
		<section aria-label="Standalone Sparkline fixture">
			<Sparkline points={standalone} label="Standalone history" animated={animate} dashed={stale} />
			<div class="actions">
				<button onclick={() => (standalone = [1, 4, 2, 5])}>Show history</button>
				<button onclick={() => (standalone = [6, 2, 8, 3])}>Update history</button>
				<button onclick={() => (standalone = [])}>Clear history</button>
				<button onclick={() => (standalone = [NaN, Infinity])}>Invalid history</button>
				<button onclick={() => (animate = !animate)}>Toggle history motion</button>
			</div>
		</section>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 60rem;
			margin-inline: auto;
			padding: var(--knead-space-4, 1rem);
		}
		section {
			min-inline-size: 0;
			background: var(--knead-surface-desk, Canvas);
			color: var(--knead-text, CanvasText);
			display: grid;
			gap: var(--knead-space-3);
			padding: var(--knead-space-4);
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: var(--knead-space-2);
		}
		button {
			font: inherit;
		}
	}
</style>
