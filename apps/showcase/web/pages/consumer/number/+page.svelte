<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Number as RootNumber, ThemeProvider, type MotionPreference } from '@kneadui/core';
	import { Number, type Outcome } from '@kneadui/core/number';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const asked = params.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const locale = params.get('locale');
	const stub = known(asked)
		? createHostStub(asked, locale ? { report: { locale } } : {})
		: undefined;
	if (stub) setKneadHost(stub.port);
	const motions: readonly MotionPreference[] = ['system', 'reduced', 'none'];
	let motion = $state<MotionPreference>(
		motions.find((value) => value === params.get('motion')) ?? 'system'
	);
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	let ready = $state(false);
	let outcome = $state.raw<Outcome<number>>({
		status: 'confirmed',
		value: params.get('format') === 'inherited-percent' ? 0.5 : 1200
	});
	let previous = $derived(outcome.status === 'confirmed' ? outcome.value : outcome.previous);
	const format: Intl.NumberFormatOptions =
		params.get('format') === 'inherited-percent'
			? (Object.create({ style: 'percent' }) as Intl.NumberFormatOptions)
			: {
					minimumFractionDigits: 1,
					maximumFractionDigits: 1,
					...(params.get('notation') === 'scientific' ? { notation: 'scientific' } : {})
				};

	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Number — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Number</h1>
	<p data-testid="same-number">Same Number: {Number === RootNumber}</p>
	<ThemeProvider {mode} {motion}>
		<section aria-label="Outcome fixture">
			<Number
				{outcome}
				{format}
				label="Images rendered"
				size={params.get('size') === 'xl' ? 'xl' : 'l'}
			/>
			<div class="actions">
				<button
					type="button"
					onclick={() => (outcome = { status: 'pending', previous, proposed: 1450.5 })}
					>Request 1450</button
				>
				<button type="button" onclick={() => (outcome = { status: 'confirmed', value: 1450.5 })}
					>Confirm 1450</button
				>
				<button
					type="button"
					onclick={() => (outcome = { status: 'failed', previous, reason: 'Connection lost' })}
					>Fail request</button
				>
				<button
					type="button"
					onclick={() => (outcome = { status: 'pending', previous, proposed: 2000 })}
					>Request 2000</button
				>
				<button
					type="button"
					onclick={() => (outcome = { status: 'failed', previous, reason: 'Rejected by adapter' })}
					>Fail second request</button
				>
				<button type="button" onclick={() => (outcome = { status: 'pending' })}>Unknown</button>
				<button type="button" onclick={() => (outcome = { status: 'confirmed', value: 0 })}
					>Confirm zero</button
				>
				<button type="button" onclick={() => (outcome = { status: 'confirmed', value: NaN })}
					>Invalid observation</button
				>
				<button type="button" onclick={() => (outcome = { status: 'confirmed', value: 1e20 })}
					>Confirm long</button
				>
				<button type="button" onclick={() => (motion = 'none')}>Disable motion</button>
				{#if stub}<button type="button" onclick={() => stub.update({ locale: 'de-DE' })}
						>German locale</button
					>{/if}
			</div>
		</section>
		<section aria-label="Independent initial states">
			<RootNumber
				outcome={{ status: 'pending', previous: 0, proposed: 5 }}
				label="Independent pending"
			/>
			<RootNumber
				outcome={{ status: 'failed', reason: 'Not observed' }}
				label="Independent failure"
			/>
		</section>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	main {
		max-inline-size: 52rem;
		margin-inline: auto;
		padding: var(--knead-space-4);
	}
	section {
		background: var(--knead-surface-desk, Canvas);
		color: var(--knead-text, CanvasText);
		padding: var(--knead-space-4);
		display: grid;
		gap: var(--knead-space-3);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--knead-space-2);
	}
	button {
		font: inherit;
	}
</style>
