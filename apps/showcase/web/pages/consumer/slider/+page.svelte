<script lang="ts">
	import { mount, onMount, unmount, untrack } from 'svelte';
	import ShadowSliderFixture from './ShadowSliderFixture.svelte';
	import { Slider as RootSlider, ThemeProvider, Button } from '@kneadui/core';
	import { Slider } from '@kneadui/core/slider';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const mode = untrack(() => (url.searchParams.get('mode') === 'dark' ? 'dark' : 'light'));
	const motion = untrack(() => (url.searchParams.get('motion') === 'none' ? 'none' : 'system'));
	const dir = untrack(() => (url.searchParams.get('dir') === 'rtl' ? 'rtl' : 'ltr'));
	const live = untrack(() => url.searchParams.get('policy') === 'live');
	let ready = $state(false);
	let confirmed = $state(40);
	let preview = $state<number | undefined>();
	let requested = $state<number | undefined>();
	let commits = $state(0);
	let resetKey = $state(0);
	let disabled = $state(false);
	let shadow = $state(false);
	function mountShadow(host: HTMLElement) {
		const root = host.attachShadow({ mode: 'open' });
		const instance = mount(ShadowSliderFixture, { target: root });
		return () => {
			void unmount(instance);
		};
	}
	onMount(() => {
		ready = true;
	});
</script>

<svelte:head><title>Slider — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<ThemeProvider {mode} {motion}>
		<div class="fixture">
			<h1>Neutral comparison</h1>
			<p>
				Fictional fixture. No media or service connection. Same public component: {Slider ===
					RootSlider}
			</p>
			<section aria-label="Comparison reveal example" {dir}>
				<div class="swatch" aria-hidden="true" style:--reveal={(preview ?? confirmed) + '%'}></div>
				<Slider
					label="Comparison reveal"
					value={confirmed}
					min={0}
					max={100}
					step={5}
					{resetKey}
					{disabled}
					busy={requested !== undefined}
					name="reveal"
					formatValue={(value) => value + '%'}
					onpreview={(value) => {
						preview = value;
						// Match callers whose value is purely local presentation, not an operation outcome.
						if (live) confirmed = value;
					}}
					oncancel={() => {
						preview = undefined;
					}}
					oncommit={(value) => {
						preview = undefined;
						requested = value;
						commits++;
					}}
				/>
				<p data-testid="confirmed">Confirmed {confirmed}%</p>
				<p data-testid="requested">Requested {requested === undefined ? '—' : requested + '%'}</p>
				<p data-testid="commits">Commits {commits}</p>
				<Button
					disabled={requested === undefined}
					onclick={() => {
						confirmed = requested ?? confirmed;
						requested = undefined;
					}}>Confirm request</Button
				>
				<Button
					onclick={() => {
						resetKey++;
					}}>Replace source</Button
				>
				<Button
					onclick={() => {
						disabled = !disabled;
					}}>Toggle disabled</Button
				>
			</section>
			<Button onclick={() => (shadow = true)}>Mount shadow range</Button>
			{#if shadow}<div data-testid="shadow-slider" {@attach mountShadow}></div>{/if}
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 36rem;
			margin: auto;
			padding: 1rem;
		}
		.fixture {
			background: var(--knead-surface-resting, Canvas);
			color: var(--knead-text, CanvasText);
			padding: 1rem;
		}
		section {
			display: grid;
			gap: 0.5rem;
		}
		.swatch {
			block-size: 6rem;
			border-radius: var(--knead-radius-inner);
			background: linear-gradient(90deg, #bbb var(--reveal), #444 var(--reveal));
		}
	}
</style>
