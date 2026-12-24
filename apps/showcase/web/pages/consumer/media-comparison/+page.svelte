<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		Button,
		MediaComparison as RootComparison,
		MediaFrame as RootFrame,
		ThemeProvider
	} from '@kneadui/core';
	import { MediaComparison, type MediaComparisonState } from '@kneadui/core/media-comparison';
	import { MediaFrame } from '@kneadui/core/media-frame';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const mode = untrack(() => (url.searchParams.get('mode') === 'dark' ? 'dark' : 'light'));
	const motion = untrack(() => (url.searchParams.get('motion') === 'none' ? 'none' : 'system'));
	const dir = untrack(() => (url.searchParams.get('dir') === 'rtl' ? 'rtl' : 'ltr'));
	const custom = untrack(() => url.searchParams.has('custom'));
	const interactive = untrack(() => url.searchParams.has('interactive'));
	const cssRtl = untrack(() => url.searchParams.has('css-rtl'));
	const inForm = untrack(() => url.searchParams.has('form'));
	const shallow = untrack(() => url.searchParams.has('shallow'));
	const tall = untrack(() => url.searchParams.has('tall'));
	let ready = $state(false);
	let aligned = $state(!interactive);
	let narrow = $state(false);
	let mixed = $state(false);
	let invalid = $state(false);
	let candidateState = $state<MediaComparisonState>('ready');
	let resetKey = $state(0);
	let interactions = $state(0);
	let baseRatio = $derived(shallow ? 8 : tall ? 1 / 8 : 16 / 9);
	let ratio = $derived(invalid ? Number.NaN : mixed ? 3 / 4 : baseRatio);
	onMount(() => {
		ready = true;
	});
</script>

<svelte:head><title>Media comparison — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<ThemeProvider {mode} {motion} class={custom ? 'custom-theme' : ''}>
		<div class="fixture" {dir} style:direction={cssRtl ? 'rtl' : undefined}>
			<h1>Media comparison</h1>
			<p>
				Fictional, local graphics. Same public components: {RootComparison === MediaComparison &&
					RootFrame === MediaFrame}
			</p>
			<div class="actions">
				<Button onclick={() => (aligned = !aligned)}>Toggle alignment</Button>
				<Button onclick={() => resetKey++}>Replace pair</Button>
				<Button onclick={() => (mixed = !mixed)}>Toggle mixed ratios</Button>
				<Button onclick={() => (invalid = !invalid)}>Toggle invalid ratio</Button>
				<Button onclick={() => (narrow = !narrow)}>Toggle narrow allocation</Button>
				{#each ['loading', 'missing', 'error', 'ready'] as state (state)}
					<Button onclick={() => (candidateState = state as MediaComparisonState)}
						>Set {state}</Button
					>
				{/each}
			</div>
			<p data-testid="fixture-state">
				Pair {resetKey} · {aligned ? 'Aligned' : 'Unaligned'} · {candidateState}
			</p>
			<div class="allocation" class:narrow>
				{#snippet reference()}
					{#if interactive}
						<button onclick={() => interactions++}>Inspect original</button>
					{:else}
						<svg viewBox="0 0 160 90" role="img" aria-label="Original light gray frame">
							<rect width="160" height="90" fill={resetKey % 2 === 0 ? '#e0e0e0' : '#d0d0d0'} />
							<rect x="45" y="24" width="70" height="42" fill="#b0b0b0" />
						</svg>
					{/if}
				{/snippet}
				{#snippet candidate()}
					{#if candidateState === 'ready'}
						<svg
							viewBox={mixed ? '0 0 90 120' : '0 0 160 90'}
							role="img"
							aria-label="Candidate dark gray frame"
						>
							<rect width="160" height="120" fill={resetKey % 2 === 0 ? '#606060' : '#505050'} />
							<circle cx={mixed ? 45 : 80} cy={mixed ? 60 : 45} r="16" fill="#808080" />
						</svg>
					{:else}
						<p class="placeholder">
							Candidate {candidateState}{shallow
								? ' — original data is unavailable for this reference; the owner must resolve the missing media before comparison.'
								: ''}
						</p>
					{/if}
				{/snippet}
				{#snippet pair()}
					<MediaComparison
						{reference}
						{candidate}
						{aligned}
						{resetKey}
						{candidateState}
						referenceRatio={baseRatio}
						candidateRatio={ratio}
						referenceLabel="Original"
						candidateLabel="Restored"
						description="Static fictional comparison, no approval implied."
					/>
				{/snippet}
				{#if inForm}<form aria-label="Owner form">
						<input aria-label="Owner value" name="owner" value="saved" />{@render pair()}<button
							type="reset">Reset owner form</button
						>
					</form>{:else}{@render pair()}{/if}
			</div>
			<p data-testid="interactions">Interactions {interactions}</p>
			<h2>Standalone media frame</h2>
			<div class="single">
				<MediaFrame ratio={1}>
					<img
						alt="Wide gray rectangle contained in a square frame"
						src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='80'%3E%3Crect width='160' height='80' fill='%23aaaaaa'/%3E%3C/svg%3E"
					/>
				</MediaFrame>
			</div>
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 48rem;
			margin: auto;
			padding: 1rem;
		}
		.fixture {
			background: var(--knead-surface-resting, Canvas);
			color: var(--knead-text, CanvasText);
			padding: 1rem;
		}
		:global(.custom-theme) {
			--knead-accent: #b40063;
			--knead-surface-resting: #ffd7f0;
			--knead-text: #19101b;
			--knead-text-secondary: #352234;
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem;
		}
		.allocation {
			inline-size: 100%;
		}
		.allocation.narrow {
			max-inline-size: 320px;
		}
		.single {
			max-inline-size: 12rem;
		}
		.placeholder {
			margin: 0;
			padding: 0.5rem;
			text-align: center;
		}
	}
</style>
