<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, PlayerQueue, ThemeProvider, type PlayerQueueState } from '@kneadui/core';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import { createFixturePlayer, createFixtureState } from '../../demo/fixture-player';

	let ready = $state(false);
	let firstBrand = $state<'linen' | 'iris'>('linen');
	let first = $state.raw<PlayerQueueState>(createFixtureState());
	let second = $state.raw<PlayerQueueState>(createFixtureState('missing-art'));
	const firstPlayer = createFixturePlayer({
		latencyMs: 0,
		autoAdvance: false,
		onchange: (next) => {
			first = next;
		}
	});
	const secondPlayer = createFixturePlayer({
		latencyMs: 0,
		autoAdvance: false,
		scenario: 'missing-art',
		onchange: (next) => {
			second = next;
		}
	});
	onMount(() => {
		first = firstPlayer.getState();
		second = secondPlayer.getState();
		ready = true;
		return () => {
			firstPlayer.dispose();
			secondPlayer.dispose();
		};
	});
</script>

<svelte:head><title>Package proof — Knead UI</title></svelte:head>

<main data-lab-ready={ready}>
	<a href="/">← Back to the interaction lab</a>
	<p><a href="/consumer/seek">Explore the shared seek control →</a></p>
	<p><a href="/consumer/motion">See one motion policy drive every animation →</a></p>
	<p><a href="/consumer/icon">Draw icons, still and moving, with one Icon →</a></p>
	<p><a href="/consumer/weather-icon">Show the weather: three cycles, then rest →</a></p>
	<p><a href="/consumer/widget-board?host=chatgpt">Fit a home of widgets to the host →</a></p>
	<p>
		<a href="/consumer/dashboard?host=chatgpt"
			>Fill the dashboard template with numbers and tables →</a
		>
	</p>
	<p>
		<a href="/consumer/review-desk?host=chatgpt"
			>Rate drawn pictures in the review-desk template →</a
		>
	</p>
	<p>
		<a href="/consumer/review-desk-window"
			>Fill a window with the review desk, under its own bar →</a
		>
	</p>
	<p><a href="/consumer/home?host=chatgpt">Open a home's tiles into panels →</a></p>
	<p><a href="/consumer/home-lead?host=chatgpt">Put a busy lead beside running work →</a></p>
	<p><a href="/consumer/host?host=chatgpt">Run a part against each stub host →</a></p>
	<p><a href="/consumer/inline-card?host=codex">Open every panel inside an inline card →</a></p>
	<p><a href="/consumer/telegram">Run it in a Telegram Mini App, on the real adapter →</a></p>
	<p class="eyebrow">KNEAD UI / CONSUMER PROOF</p>
	<h1>One package. Independent instances.</h1>
	<p>
		This route imports the built package and its exported stylesheet. Its two fictional players have
		separate state and presentation.
	</p>
	<button
		class="theme-toggle"
		type="button"
		onclick={() => {
			firstBrand = firstBrand === 'linen' ? 'iris' : 'linen';
		}}>Change first theme</button
	>
	<div class="examples">
		<section aria-label="First package instance">
			<ThemeProvider brand={firstBrand} mode="light" motion="system">
				<div class="frame">
					<PlayerQueue
						state={first}
						onintent={firstPlayer.dispatch}
						label="First instance"
						queueOpen={true}
					/>
				</div>
			</ThemeProvider>
		</section>
		<section aria-label="Second package instance">
			<ThemeProvider brand="iris" mode="dark" motion="none">
				<div class="frame">
					<PlayerQueue
						state={second}
						onintent={secondPlayer.dispatch}
						label="Second instance"
						queueOpen={true}
					/>
				</div>
			</ThemeProvider>
		</section>
	</div>
	<section class="nested" aria-label="Inherited motion preference">
		<h2>A child keeps its parent's restriction.</h2>
		<p>The parent uses no motion; the nested provider requests system policy.</p>
		<ThemeProvider motion="none"
			><ThemeProvider motion="system" character="expressive"
				><Button>Nested preference check</Button></ThemeProvider
			></ThemeProvider
		>
	</section>
	<p class="footnote">
		Package consumption and profile simulation do not establish live ChatGPT integration.
	</p>
</main>

<style>
	:global(body) {
		margin: 0;
		background: #f1eee8;
	}
	main {
		max-width: 1180px;
		padding: 2.5rem clamp(1rem, 4vw, 3rem);
		margin: 0 auto;
		font-family: system-ui, sans-serif;
		color: #292620;
	}
	a {
		color: #684936;
		font-size: 0.85rem;
	}
	.eyebrow {
		font-size: 0.65rem;
		letter-spacing: 0.12em;
		margin: 2.5rem 0 1rem;
	}
	h1 {
		font-weight: 550;
		font-size: clamp(1.8rem, 4vw, 3rem);
		letter-spacing: -0.05em;
		line-height: 1.1;
	}
	p {
		max-width: 65ch;
		line-height: 1.6;
		font-size: 0.9rem;
	}
	.examples {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1.5rem;
		margin-top: 1.5rem;
	}
	.examples section {
		min-width: 0;
	}
	.frame {
		padding: 1rem;
		border-radius: 1.5rem;
		background: var(--knead-surface-desk);
	}
	.theme-toggle {
		min-height: 44px;
		padding: 0.6rem 1rem;
		background: #684936;
		color: #fffaf5;
		border: 0;
		border-radius: 0.7rem;
		font: inherit;
		cursor: pointer;
		margin-top: 0.8rem;
	}
	.theme-toggle:focus-visible,
	a:focus-visible {
		outline: 2px solid #805229;
		outline-offset: 4px;
	}
	.nested {
		margin-top: 2rem;
		padding-top: 1rem;
		border-top: 1px solid #d2cbc0;
	}
	h2 {
		font-size: 1.1rem;
	}
	.footnote {
		font-size: 0.75rem;
		color: #696158;
		margin-top: 2rem;
	}
	@media (max-width: 800px) {
		.examples {
			grid-template-columns: 1fr;
		}
	}
</style>
