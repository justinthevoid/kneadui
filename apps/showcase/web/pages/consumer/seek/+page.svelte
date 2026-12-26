<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, SeekControl, ThemeProvider } from '@kneadui/core';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let ready = $state(false);
	let observed = $state<number | undefined>(42);
	let duration = $state<number | undefined>(220);
	let requested = $state<number | undefined>(undefined);
	let epoch = $state(0);
	let disabled = $state(false);
	let rangeVisible = $state(true);
	let commits = $state(0);
	let secondObserved = $state(42);
	let secondRequested = $state<number | undefined>(undefined);
	let secondCommits = $state(0);
	let dark = $state(false);
	onMount(() => {
		ready = true;
	});

	function request(value: number) {
		requested = value;
		commits += 1;
	}
	function restore() {
		observed = 42;
		duration = 220;
		disabled = false;
		rangeVisible = true;
		requested = undefined;
		epoch += 1;
	}
</script>

<svelte:head><title>Seek control — Knead UI</title></svelte:head>

<main data-lab-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<header>
		<p class="eyebrow">KNEAD UI / SEEK CONTROL</p>
		<h1>Every second stays in your hands.</h1>
		<p class="intro">
			Try the same timeline in two player styles. A preview follows your input immediately; a
			request becomes an observation only when you confirm it.
		</p>
		<p class="fixture-note">Fictional component lab · no audio or service connection</p>
	</header>
	<div class="examples">
		<section aria-label="Observed timeline example" data-commit-count={commits}>
			<ThemeProvider
				brand="linen"
				mode={dark ? 'dark' : 'light'}
				character="tactile"
				motion="system"
			>
				<div class="card">
					<div class="identity">
						<span class="artwork linen" aria-hidden="true"></span>
						<div>
							<p class="eyebrow">OBSERVED POSITION</p>
							<h2>Daylight, slowly</h2>
							<p class="artist">The Quiet Hours</p>
						</div>
					</div>
					<SeekControl
						label="Observed player seek"
						formatValue={(value) => value + ' seconds'}
						observedPosition={observed}
						{duration}
						requestedPosition={requested}
						busy={requested !== undefined}
						{disabled}
						{rangeVisible}
						resetKey={epoch}
						explanation={disabled ? 'Seeking is temporarily unavailable.' : undefined}
						oncommit={request}
					/>
					<p class="policy">After a request, the thumb returns to the latest player observation.</p>
					<Button
						disabled={requested === undefined}
						onclick={() => {
							if (requested !== undefined) observed = requested;
							requested = undefined;
						}}>Confirm first request</Button
					>
					<p class="receipt">
						Committed requests: <span data-testid="first-commits">{commits}</span>
					</p>
				</div>
			</ThemeProvider>
		</section>
		<section aria-label="Requested timeline example" data-commit-count={secondCommits}>
			<ThemeProvider brand="iris" mode="dark" character="tactile" motion="none">
				<div class="card">
					<div class="identity">
						<span class="artwork iris" aria-hidden="true"></span>
						<div>
							<p class="eyebrow">REQUESTED POSITION</p>
							<h2>A little further</h2>
							<p class="artist">Velvet Satellites</p>
						</div>
					</div>
					<SeekControl
						label="Requested player seek"
						observedPosition={secondObserved}
						duration={220}
						requestedPosition={secondRequested}
						requestedThumb={true}
						busy={secondRequested !== undefined}
						resetKey="second-player"
						oncommit={(value) => {
							secondRequested = value;
							secondCommits += 1;
						}}
					/>
					<p class="policy">
						The thumb can stay at the requested time while the observation stays visible.
					</p>
					<Button
						disabled={secondRequested === undefined}
						onclick={() => {
							if (secondRequested !== undefined) secondObserved = secondRequested;
							secondRequested = undefined;
						}}>Confirm second request</Button
					>
					<p class="receipt">
						Committed requests: <span data-testid="second-commits">{secondCommits}</span>
					</p>
				</div>
			</ThemeProvider>
		</section>
	</div>
	<details open class="observations">
		<summary>Change the incoming state</summary>
		<p>These controls change the first example. The second player keeps its own state.</p>
		<div class="actions">
			<button
				onclick={() => {
					observed = 61;
				}}>Publish 1:01</button
			>
			<button
				onclick={() => {
					epoch += 1;
					requested = undefined;
					observed = 42;
				}}>Replace source</button
			>
			<button
				onclick={() => {
					duration = undefined;
				}}>Remove duration</button
			>
			<button
				onclick={() => {
					observed = undefined;
					duration = undefined;
				}}>Forget time</button
			>
			<button
				onclick={() => {
					observed = Number.NaN;
					duration = 220;
				}}>Report invalid time</button
			>
			<button
				onclick={() => {
					observed = 0;
					duration = 220;
				}}>Show known zero</button
			>
			<button
				onclick={() => {
					disabled = !disabled;
				}}>{disabled ? 'Enable seeking' : 'Disable seeking'}</button
			>
			<button
				onclick={() => {
					rangeVisible = !rangeVisible;
				}}>{rangeVisible ? 'Hide timeline' : 'Show timeline'}</button
			>
			<button
				onclick={() => {
					dark = !dark;
				}}>Change first theme</button
			>
			<button onclick={restore}>Restore first player</button>
		</div>
	</details>
</main>

<style>
	:global(body) {
		margin: 0;
		background: #f4f0e9;
	}
	main {
		max-inline-size: 1100px;
		margin-inline: auto;
		padding: 2rem clamp(1rem, 4vw, 3rem) 4rem;
		font-family: system-ui, sans-serif;
		color: #292620;
	}
	a {
		color: #684936;
		font-size: 0.875rem;
	}
	header {
		max-inline-size: 680px;
		margin-block: 3rem 2rem;
	}
	.eyebrow {
		margin: 0 0 0.625rem;
		font-size: 0.625rem;
		line-height: 1.5;
		letter-spacing: 0.13em;
		font-weight: 650;
	}
	h1 {
		font-size: clamp(2rem, 4vw, 3.5rem);
		font-weight: 550;
		line-height: 1.05;
		letter-spacing: -0.045em;
		margin: 0 0 1.25rem;
	}
	.intro {
		font-size: 1rem;
		line-height: 1.65;
		max-inline-size: 60ch;
	}
	.fixture-note {
		font-size: 0.75rem;
		color: #6f6457;
	}
	.examples {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.25rem;
	}
	.examples > section {
		min-inline-size: 0;
	}
	.card {
		padding: clamp(1rem, 3vw, 1.75rem);
		border: 1px solid var(--knead-border);
		border-radius: 1.5rem;
		background: var(--knead-surface-resting);
		color: var(--knead-text);
		box-shadow: var(--knead-shadow-resting);
	}
	.identity {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-block-end: 1.25rem;
	}
	.identity > div {
		min-inline-size: 0;
	}
	.identity .eyebrow {
		color: var(--knead-text-secondary);
	}
	h2 {
		margin: 0;
		font-size: 1.25rem;
		line-height: 1.35;
		font-weight: 600;
		letter-spacing: -0.025em;
		overflow-wrap: anywhere;
	}
	.artist {
		color: var(--knead-text-secondary);
		margin: 0.25rem 0 0;
		font-size: 0.875rem;
	}
	.artwork {
		flex: 0 0 3.5rem;
		block-size: 3.5rem;
		border-radius: 0.875rem;
		background:
			radial-gradient(circle at 65% 30%, #ffe2a9 0 18%, transparent 19%),
			linear-gradient(145deg, #bd896f, #574f4d);
	}
	.artwork.iris {
		background:
			radial-gradient(circle at 65% 30%, #ffd7ec 0 18%, transparent 19%),
			linear-gradient(145deg, #8771b1, #34374f);
	}
	.policy {
		min-block-size: 3em;
		font-size: 0.8125rem;
		line-height: 1.5;
		color: var(--knead-text-secondary);
		margin-block: 1rem;
	}
	.receipt {
		margin: 0.75rem 0 0;
		color: var(--knead-text-secondary);
		font-size: 0.75rem;
	}
	.observations {
		margin-block-start: 2rem;
		padding-block-start: 1.25rem;
		border-block-start: 1px solid #d8cfc2;
	}
	summary {
		cursor: pointer;
		font-weight: 600;
		padding-block: 0.5rem;
	}
	.observations p {
		font-size: 0.8125rem;
		line-height: 1.6;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.actions button {
		min-block-size: 2.75rem;
		padding: 0.5rem 0.875rem;
		border: 1px solid #b4a28b;
		border-radius: 0.75rem;
		background: #fffaf3;
		color: #493b2c;
		font: inherit;
		font-size: 0.8125rem;
		cursor: pointer;
	}
	a:focus-visible,
	summary:focus-visible,
	.actions button:focus-visible {
		outline: 3px solid #805229;
		outline-offset: 3px;
	}
	@media (max-width: 760px) {
		.examples {
			grid-template-columns: minmax(0, 1fr);
		}
		header {
			margin-block-start: 2rem;
		}
	}
</style>
