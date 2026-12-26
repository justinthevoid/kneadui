<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { ThemeProvider, PlayerQueue, Button } from '$core';
	import type { PlayerIntent, PlayerQueueState } from '$core';
	import {
		createFixturePlayer,
		createFixtureState,
		type FixtureScenario
	} from '../demo/fixture-player';
	import '$core/styles/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let ready = $state(false);
	let host = $state<'standalone' | 'chatgpt'>('standalone');
	let brand = $state<'linen' | 'iris'>('linen');
	let mode = $state<'light' | 'dark' | 'system' | 'host'>('light');
	let density = $state<'compact' | 'comfortable' | 'touch'>('comfortable');
	let character = $state<'precise' | 'tactile' | 'expressive'>('tactile');
	let motion = $state<'system' | 'reduced' | 'none'>('system');
	let narrow = $state(false);
	let scenario = $state<FixtureScenario>('normal');
	let latency = $state(280);
	let failureArmed = $state(false);
	let queueOpen = $state(true);
	const initialFixture = createFixtureState();
	const experimentEntryId = initialFixture.entries[1]?.id;
	let playerState = $state.raw<PlayerQueueState>(initialFixture);
	let experimentHeading: HTMLHeadingElement | undefined = $state();
	let experimentIndex = $derived(
		playerState.entries.findIndex((entry) => entry.id === experimentEntryId)
	);
	let experimentEntry = $derived(playerState.entries[experimentIndex]);
	let experimentUnavailable = $derived.by(() => {
		if (!ready) return 'The interactive demo is loading.';
		if (playerState.pending)
			return 'Waiting for confirmation. The queue stays in its confirmed order.';
		if (!playerState.entries.length)
			return 'Choose Evening rotation in the test controls to try a move.';
		if (!experimentEntry)
			return 'The demo track was removed. Reset this scene in the test controls to bring it back.';
		if (playerState.entries.length < 2)
			return 'This experiment needs two tracks. Reset this scene in the test controls.';
		if (!playerState.queueContext?.canMove)
			return 'Enable Allow queue movement in the test controls to try a move.';
		return null;
	});
	let experimentHint = $derived(
		experimentUnavailable ??
			`Move “${experimentEntry?.title}” ${experimentIndex === 0 ? 'down' : 'up'} one place.`
	);
	let restrictedMotion = $derived(motion !== 'system' || prefersReducedMotion.current);
	let themeHint = $derived(
		`ChatGPT uses host colors. Your ${brand === 'linen' ? 'Linen' : 'Iris'} choice is kept for Standalone.`
	);
	let lastIntent = $state<PlayerIntent | null>(null);
	let preview = $state<{ entryId: string; positionSeconds: number } | null>(null);
	const player = createFixturePlayer({
		onchange: (next) => {
			playerState = next;
		}
	});
	onMount(() => {
		playerState = player.getState();
		ready = true;
		return () => player.dispose();
	});

	function send(intent: PlayerIntent) {
		lastIntent = intent;
		preview = null;
		failureArmed = false;
		player.dispatch(intent);
	}

	async function openExperiment(event: MouseEvent) {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
			return;
		event.preventDefault();
		queueOpen = true;
		await tick();
		experimentHeading?.focus({ preventScroll: true });
		experimentHeading?.scrollIntoView({ block: 'start', behavior: 'auto' });
	}

	function tryQueueMove() {
		if (experimentUnavailable) return;
		const context = playerState.queueContext;
		const entry = experimentEntry;
		const neighbor = playerState.entries[experimentIndex === 0 ? 1 : experimentIndex - 1];
		if (!context?.canMove || !entry || !neighbor) return;
		send({
			type: 'move',
			entryId: entry.id,
			destination: {
				type: experimentIndex === 0 ? 'after' : 'before',
				entryId: neighbor.id
			},
			sourceEpoch: context.sourceEpoch,
			queueRevision: context.revision
		});
	}

	function resetScene() {
		preview = null;
		lastIntent = null;
		failureArmed = false;
		player.reset(scenario);
	}
</script>

<svelte:head>
	<title>Knead UI — Interaction lab</title>
	<meta
		name="description"
		content="The first Knead UI study: a soft, tactile Svelte player and queue with independent themes and purposeful motion."
	/>
</svelte:head>

<ThemeProvider {host} {brand} {mode} {density} {character} {motion}>
	<div class="lab" data-lab-ready={ready}>
		<div class="wrap">
			<header class="masthead">
				<a class="wordmark" href="#top">
					<svg viewBox="0 0 32 32" width="29" height="29" aria-hidden="true"
						><path
							d="M16 3c2.4 8 5 10.6 13 13-8 2.4-10.6 5-13 13C13.6 21 11 18.4 3 16 11 13.6 13.6 11 16 3Z"
							fill="currentColor"
						/><circle cx="16" cy="16" r="3" fill="var(--knead-surface-desk)" /></svg
					>
					Knead<span> UI</span>
				</a>
				<nav aria-label="Lab navigation">
					<a href="#playground">Playground</a>
					<a href="#controls">Themes & motion</a>
					<a href="/cards">Cards</a>
					<a href="/consumer">Package proof <span aria-hidden="true">↗</span></a>
				</nav>
				<span class="build-label">FIRST STUDY <span class="small-dot"></span></span>
			</header>

			<main id="top">
				<section class="intro" aria-labelledby="intro-title">
					<div>
						<p class="eyebrow">A SVELTE COMPONENT SYSTEM, TAKING SHAPE</p>
						<h1 id="intro-title">Interfaces with<br />a softer touch.</h1>
					</div>
					<div class="intro-note">
						<p>Need UI? Knead UI.</p>
						<span>One player. Independent themes. <br />Motion that follows your lead.</span>
					</div>
				</section>

				<div class="workspace">
					<section class="stage" id="playground" aria-labelledby="stage-title">
						<div class="stage-heading">
							<div>
								<span class="section-number">01 / COMPOSITION</span>
								<h2 id="stage-title">Player & queue</h2>
							</div>
							<a class="experiment-link" href="#queue-experiment" onclick={openExperiment}>
								Try queue movement
								<svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true"
									><path
										d="M8 3v10m-4-4 4 4 4-4"
										stroke="currentColor"
										stroke-width="1.5"
										stroke-linecap="round"
										stroke-linejoin="round"
									/></svg
								>
							</a>
						</div>
						<div
							class="specimen"
							style:max-width={narrow ? '320px' : undefined}
							data-narrow={narrow}
						>
							<PlayerQueue
								state={playerState}
								onintent={send}
								onpreview={(value) => {
									preview = value;
								}}
								label="Evening rotation"
								bind:queueOpen
							>
								{#snippet queueHeader()}
									<div class="queue-experiment">
										<div class="experiment-intro">
											<div>
												<h3 id="queue-experiment" tabindex="-1" bind:this={experimentHeading}>
													Feel a small move.
												</h3>
												<p id="experiment-action-hint" class="experiment-caption">
													{experimentHint}
												</p>
											</div>
											<Button
												variant="secondary"
												disabled={!ready}
												aria-disabled={Boolean(experimentUnavailable)}
												aria-describedby="experiment-action-hint"
												busy={playerState.pending?.intent.type === 'move'}
												onclick={tryQueueMove}>Move a track</Button
											>
										</div>
										<div class="quick-compare">
											<label>
												<span>Compare theme</span>
												<select
													bind:value={brand}
													aria-describedby={host === 'chatgpt' ? 'quick-theme-context' : undefined}
												>
													<option value="linen">Linen</option><option value="iris">Iris</option>
												</select>
											</label>
											<label>
												<span>Compare character</span>
												<select bind:value={character}>
													<option value="precise">Precise</option><option value="tactile"
														>Tactile</option
													><option value="expressive">Expressive</option>
												</select>
											</label>
										</div>
										<p class="experiment-caption experiment-observe">
											{restrictedMotion
												? 'Motion is restricted. The same order change still applies after confirmation.'
												: 'Watch the tracks make room, then choose another character and move it again.'}
										</p>
										{#if host === 'chatgpt'}<p class="theme-context" id="quick-theme-context">
												{themeHint}
											</p>{/if}
									</div>
								{/snippet}
							</PlayerQueue>
						</div>
						<div class="state-line">
							<span
								><span class="status-dot" data-pending={Boolean(playerState.pending)}
								></span>{playerState.pending
									? 'Awaiting acknowledgment'
									: playerState.error
										? 'Ready to recover'
										: 'Ready for your next move'}</span
							>
							<span>{narrow ? '320 px specimen' : 'Fluid specimen'}</span>
						</div>
						<p class="fixture-note">
							Fictional tracks and playback. No music service is connected.
						</p>
						{#if host === 'chatgpt'}<p class="host-note">
								ChatGPT profile preview · Live host integration comes in a later slice.
							</p>{/if}
					</section>

					<aside class="controls" id="controls" aria-labelledby="controls-title">
						<div class="control-heading">
							<div>
								<span class="section-number">02 / PERSONALITY</span>
								<h2 id="controls-title">Find your feeling.</h2>
							</div>
							<span class="alpha">α</span>
						</div>
						<fieldset class="choice-group">
							<legend>Surface</legend>
							<div class="segmented">
								<button
									type="button"
									aria-pressed={host === 'standalone'}
									onclick={() => {
										host = 'standalone';
									}}>Standalone</button
								>
								<button
									type="button"
									aria-pressed={host === 'chatgpt'}
									onclick={() => {
										host = 'chatgpt';
									}}>ChatGPT preview</button
								>
							</div>
						</fieldset>
						<fieldset
							class="choice-group"
							aria-describedby={host === 'chatgpt' ? 'theme-context' : undefined}
						>
							<legend>Theme</legend>
							<div class="theme-options">
								<button
									type="button"
									class="theme-choice"
									aria-pressed={brand === 'linen'}
									onclick={() => {
										brand = 'linen';
									}}
									><span class="swatch linen" aria-hidden="true"></span><span
										>Linen<small>Warm & grounded</small></span
									><span class="choice-check" aria-hidden="true"
										>{brand === 'linen' ? '✓' : ''}</span
									></button
								>
								<button
									type="button"
									class="theme-choice"
									aria-pressed={brand === 'iris'}
									onclick={() => {
										brand = 'iris';
									}}
									><span class="swatch iris" aria-hidden="true"></span><span
										>Iris<small>Cool & luminous</small></span
									><span class="choice-check" aria-hidden="true">{brand === 'iris' ? '✓' : ''}</span
									></button
								>
							</div>
							{#if host === 'chatgpt'}<p class="theme-context" id="theme-context">
									{themeHint}
								</p>{/if}
						</fieldset>
						<div class="field-grid">
							<label
								><span id="color-mode-label">Color mode</span><select
									aria-labelledby="color-mode-label"
									bind:value={mode}
									><option value="light">Light</option><option value="dark">Dark</option><option
										value="system">System</option
									><option value="host">Host / system</option></select
								></label
							>
							<label
								><span id="density-label">Density</span><select
									aria-labelledby="density-label"
									bind:value={density}
									><option value="compact">Compact</option><option value="comfortable"
										>Comfortable</option
									><option value="touch">Touch</option></select
								></label
							>
							<label
								><span id="motion-character-label">Motion character</span><select
									aria-labelledby="motion-character-label"
									bind:value={character}
									><option value="precise">Precise</option><option value="tactile">Tactile</option
									><option value="expressive">Expressive</option></select
								></label
							>
							<label
								><span id="motion-preference-label">Motion preference</span><select
									aria-labelledby="motion-preference-label"
									bind:value={motion}
									><option value="system">Follow system</option><option value="reduced"
										>Reduced</option
									><option value="none">No motion</option></select
								></label
							>
						</div>
						<p class="control-hint">Your motion preference always takes priority over character.</p>
						<label class="toggle-row"
							><span>Try a narrow surface<small>Keep every control within reach.</small></span
							><input type="checkbox" bind:checked={narrow} /></label
						>
						<details class="stress-controls">
							<summary>Put it through its paces <span aria-hidden="true">+</span></summary>
							<div class="stress-content">
								<label
									><span id="fixture-scene-label">Fixture scene</span><select
										aria-labelledby="fixture-scene-label"
										value={scenario}
										onchange={(event) => {
											scenario = event.currentTarget.value as FixtureScenario;
											resetScene();
										}}
										><option value="normal">Evening rotation</option><option value="long"
											>Very long titles</option
										><option value="missing-art">Missing artwork</option><option value="empty"
											>Empty queue</option
										><option value="unknown-duration">Unknown duration</option></select
									></label
								>
								<label
									><span id="response-delay-label">Response delay</span><select
										aria-labelledby="response-delay-label"
										value={latency}
										onchange={(event) => {
											latency = Number(event.currentTarget.value);
											player.setLatency(latency);
										}}
										><option value={0}>Immediate</option><option value={280}>280 ms</option><option
											value={900}>900 ms · try rapid clicks</option
										></select
									></label
								>
								<Button
									variant="secondary"
									onclick={() => {
										player.failNextCommand();
										failureArmed = true;
									}}>{failureArmed ? 'Next command will fail' : 'Make next command fail'}</Button
								>
								<Button variant="quiet" onclick={() => player.setCurrentDuration(60)}
									>Set duration to 1:00</Button
								>
								<label class="toggle-row">
									<span>Allow queue movement<small>Simulate an adapter capability.</small></span>
									<input
										type="checkbox"
										checked={playerState.queueContext?.canMove ?? false}
										onchange={(event) => player.setCanMove(event.currentTarget.checked)}
									/>
								</label>
								<Button
									variant="quiet"
									disabled={!playerState.entries.length}
									onclick={() => {
										const entryId = playerState.selectedEntryId ?? playerState.currentEntryId;
										if (entryId) player.removeEntry(entryId);
									}}>Remove selected entry</Button
								>
								<Button variant="quiet" onclick={() => player.refreshQueue()}
									>Publish same queue snapshot</Button
								>
								<Button variant="quiet" onclick={resetScene}>Reset this scene</Button>
							</div>
							<details class="intent-inspector">
								<summary>Last intent</summary>
								<pre>{lastIntent
										? JSON.stringify(lastIntent, null, 2)
										: 'Use a player control to inspect its intent.'}</pre>
								{#if preview}<p>Local seek preview: {Math.round(preview.positionSeconds)} s</p>{/if}
							</details>
						</details>
					</aside>
				</div>

				<section class="principles" aria-label="What this study explores">
					<article>
						<span class="principle-mark" aria-hidden="true">↘</span>
						<h2>A little depth.</h2>
						<p>Matte surfaces, gentle edges, and a clear place for every action.</p>
					</article>
					<article>
						<span class="principle-mark" aria-hidden="true">↔</span>
						<h2>A useful response.</h2>
						<p>
							Feedback follows your input. Confirmed state stays honest while a request is pending.
						</p>
					</article>
					<article>
						<span class="principle-mark" aria-hidden="true">◌</span>
						<h2>Your own character.</h2>
						<p>Change theme, density, or motion without losing your place.</p>
					</article>
				</section>
			</main>
			<footer>
				<span>Knead UI <span class="footer-dot">·</span> Soft by nature. Made to move.</span><a
					href="https://github.com/justinthevoid/kneadui"
					>Project source <span aria-hidden="true">↗</span></a
				>
			</footer>
		</div>
	</div>
</ThemeProvider>

<style>
	:global(body) {
		margin: 0;
	}
	:global(html) {
		scroll-behavior: auto;
	}
	.lab {
		min-height: 100svh;
		background: var(--knead-surface-desk);
		color: var(--knead-text);
		font-family: var(--knead-font-body);
		padding: 0 clamp(16px, 4vw, 64px);
	}
	.wrap {
		max-width: 1180px;
		margin: 0 auto;
	}
	.masthead {
		min-height: 88px;
		display: flex;
		align-items: center;
		gap: 2rem;
		border-bottom: 1px solid var(--knead-border);
	}
	.wordmark {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 1.3rem;
		font-weight: 650;
		letter-spacing: -0.045em;
		color: var(--knead-text);
		text-decoration: none;
		white-space: nowrap;
	}
	.wordmark svg {
		color: var(--knead-accent);
	}
	.wordmark > span {
		font-weight: 420;
		margin-left: -0.4rem;
		color: var(--knead-text-secondary);
	}
	nav {
		display: flex;
		gap: 1.6rem;
		margin-left: auto;
		flex-wrap: wrap;
	}
	nav a,
	footer a {
		display: inline-flex;
		align-items: center;
		min-block-size: 44px;
		font-size: 0.875rem;
		text-decoration: none;
		color: var(--knead-text-secondary);
	}
	nav a:hover,
	footer a:hover {
		color: var(--knead-text);
		text-decoration: underline;
		text-underline-offset: 0.3rem;
	}
	.build-label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--knead-text-secondary);
		font-size: 0.6rem;
		font-weight: 600;
		letter-spacing: 0.09em;
		border: 1px solid var(--knead-border);
		padding: 0.55rem 0.65rem;
		border-radius: 100px;
		white-space: nowrap;
	}
	.small-dot {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: var(--knead-accent);
	}
	.intro {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 2rem;
		align-items: end;
		padding: 3.8rem 0 3rem;
	}
	.eyebrow,
	.section-number {
		font-size: 0.62rem;
		font-weight: 620;
		letter-spacing: 0.11em;
		color: var(--knead-text-secondary);
	}
	.eyebrow {
		margin: 0 0 1.15rem;
	}
	h1 {
		font-size: clamp(2.4rem, 4.8vw, 3.75rem);
		font-weight: 520;
		letter-spacing: -0.055em;
		line-height: 1.05;
		overflow-wrap: anywhere;
		margin: 0;
	}
	.intro-note {
		padding-bottom: 0.2rem;
		width: 250px;
	}
	.intro-note p {
		margin: 0 0 0.7rem;
		line-height: 1.55;
		font-size: 0.95rem;
		font-weight: 500;
	}
	.intro-note > span {
		font-size: 0.78rem;
		line-height: 1.65;
		color: var(--knead-text-secondary);
	}
	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 296px;
		gap: min(1.5rem, 24px);
		align-items: start;
	}
	.stage {
		min-width: 0;
		padding: min(1.65rem, 28px);
		border: 1px solid var(--knead-border);
		border-radius: 1.8rem;
		background: color-mix(in srgb, var(--knead-surface-muted) 56%, var(--knead-surface-desk));
	}
	.stage-heading,
	.control-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
	}
	.stage-heading {
		flex-wrap: wrap;
		margin-bottom: 1.25rem;
	}
	.stage-heading h2,
	.control-heading h2 {
		font-size: 1.1rem;
		letter-spacing: -0.025em;
		font-weight: 550;
		margin: 0.4rem 0 0;
	}
	.experiment-link {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-block-size: 44px;
		color: var(--knead-accent);
		font-size: 0.875rem;
		line-height: 1.4;
		text-underline-offset: 0.25em;
	}
	.experiment-link svg {
		flex: 0 0 auto;
	}
	.queue-experiment {
		padding-block: 0.25rem 1rem;
		margin-block-end: 0.5rem;
		border-block-end: 1px solid var(--knead-border);
	}
	.experiment-intro {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.75rem 1rem;
	}
	.experiment-intro > div {
		flex: 1 1 14rem;
		min-inline-size: 0;
	}
	.experiment-intro h3 {
		margin: 0 0 0.375rem;
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.4;
		scroll-margin-block-start: 1rem;
	}
	.experiment-intro h3:focus {
		outline: 2px solid var(--knead-focus);
		outline-offset: 4px;
	}
	.experiment-caption,
	.theme-context {
		margin: 0;
		color: var(--knead-text-secondary);
		font-size: 0.875rem;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.quick-compare {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr));
		gap: 0.75rem;
		max-inline-size: 28rem;
		margin-block-start: 1rem;
	}
	.experiment-observe,
	.theme-context {
		margin-block-start: 0.75rem;
	}
	.specimen {
		width: 100%;
		margin: 0 auto;
		min-width: 0;
	}
	.state-line {
		display: flex;
		justify-content: space-between;
		gap: 0.7rem;
		flex-wrap: wrap;
		padding-top: 1.3rem;
		font-size: 0.66rem;
		color: var(--knead-text-secondary);
	}
	.state-line > span:first-child {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.status-dot {
		height: 5px;
		width: 5px;
		background: var(--knead-accent);
		border-radius: 50%;
	}
	.status-dot[data-pending='true'] {
		background: var(--knead-text-secondary);
	}
	.fixture-note,
	.host-note {
		font-size: 0.66rem;
		line-height: 1.5;
		color: var(--knead-text-secondary);
		margin: 0.75rem 0 0;
	}
	.host-note {
		border-top: 1px solid var(--knead-border);
		padding-top: 0.6rem;
	}
	.controls {
		padding: min(1.3rem, 24px);
		border: 1px solid var(--knead-border);
		border-radius: 1.6rem;
		background: var(--knead-surface-resting);
		min-width: 0;
	}
	.control-heading {
		margin-bottom: 1.5rem;
	}
	.alpha {
		color: var(--knead-text-secondary);
		font:
			italic 1.6rem Georgia,
			serif;
	}
	.choice-group {
		padding: 0;
		margin: 0 0 1.35rem;
		border: 0;
		min-width: 0;
	}
	legend,
	label {
		font-size: 0.875rem;
		font-weight: 550;
	}
	legend {
		padding: 0;
		margin-bottom: 0.65rem;
	}
	.segmented {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.5rem), 1fr));
		gap: 0.2rem;
		background: var(--knead-surface-muted);
		padding: 0.25rem;
		border-radius: 0.8rem;
	}
	.segmented button {
		border: 1px solid transparent;
		background: transparent;
		color: var(--knead-text-secondary);
		font: inherit;
		font-size: 0.875rem;
		min-height: 44px;
		padding: 0.3rem 0.15rem;
		border-radius: 0.6rem;
		cursor: pointer;
	}
	.segmented button[aria-pressed='true'] {
		background: var(--knead-surface-raised);
		color: var(--knead-text);
		box-shadow: var(--knead-shadow-resting);
		border-color: var(--knead-border);
	}
	.theme-options {
		display: grid;
		gap: 0.45rem;
	}
	.theme-choice {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		text-align: left;
		width: 100%;
		background: transparent;
		color: var(--knead-text);
		border: 1px solid var(--knead-border);
		border-radius: 0.8rem;
		padding: 0.65rem 0.7rem;
		cursor: pointer;
		font: inherit;
		font-size: 0.875rem;
	}
	.theme-choice[aria-pressed='true'] {
		border-color: var(--knead-accent);
		background: var(--knead-surface-raised);
	}
	.theme-choice > span:nth-child(2) {
		min-inline-size: 0;
		overflow-wrap: anywhere;
	}
	.theme-choice small {
		display: block;
		margin-top: 0.2rem;
		font-size: 0.875rem;
		line-height: 1.4;
		color: var(--knead-text-secondary);
	}
	.swatch {
		flex: 0 0 28px;
		height: 28px;
		border-radius: 50%;
		border: 1px solid #00000015;
		box-shadow: inset 0 0 0 4px #ffffff70;
	}
	.swatch.linen {
		background: #b99b7d;
	}
	.swatch.iris {
		background: #a69ad0;
	}
	.choice-check {
		margin-left: auto;
		color: var(--knead-accent);
		font-weight: 700;
		width: 12px;
	}
	.field-grid {
		display: grid;
		gap: 1rem;
	}
	label {
		display: grid;
		gap: 0.5rem;
		min-width: 0;
	}
	select {
		box-sizing: border-box;
		width: 100%;
		min-inline-size: 0;
		min-height: 44px;
		padding: 0.55rem 0.6rem;
		background: var(--knead-surface-raised);
		color: var(--knead-text);
		border: 1px solid var(--knead-border);
		border-radius: 0.65rem;
		font: inherit;
		font-size: 1rem;
	}
	.control-hint {
		font-size: 0.875rem;
		line-height: 1.55;
		color: var(--knead-text-secondary);
		margin: 0.8rem 0 1.2rem;
	}
	.toggle-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		padding-top: 1.15rem;
		border-top: 1px solid var(--knead-border);
		cursor: pointer;
	}
	.toggle-row small {
		display: block;
		font-size: 0.875rem;
		font-weight: 400;
		line-height: 1.4;
		color: var(--knead-text-secondary);
		margin-top: 0.3rem;
	}
	.toggle-row input {
		width: 20px;
		height: 20px;
		flex: 0 0 20px;
		cursor: pointer;
	}
	.stress-controls {
		margin-top: 1.15rem;
		padding-top: 1.15rem;
		border-top: 1px solid var(--knead-border);
	}
	summary {
		cursor: pointer;
		font-size: 0.875rem;
		min-block-size: 44px;
		line-height: 1.5;
	}
	.stress-controls > summary {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		list-style: none;
		min-height: 44px;
		align-items: center;
	}
	.stress-controls > summary::-webkit-details-marker {
		display: none;
	}
	.stress-controls[open] > summary > span {
		transform: rotate(45deg);
	}
	.stress-content {
		display: grid;
		gap: 1rem;
		padding-top: 1.2rem;
	}
	.intent-inspector {
		border-top: 1px solid var(--knead-border);
		padding-top: 0.8rem;
		margin-top: 1rem;
	}
	.intent-inspector pre {
		font-size: 0.63rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		background: var(--knead-surface-muted);
		border-radius: 0.5rem;
		padding: 0.7rem;
		line-height: 1.5;
	}
	.intent-inspector p {
		font-size: 0.66rem;
	}
	.principles {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 2.8rem;
		padding: 2.4rem 0 2.6rem;
	}
	.principles article {
		min-width: 0;
	}
	.principle-mark {
		color: var(--knead-accent);
		font-size: 1.1rem;
	}
	.principles h2 {
		font-size: 0.83rem;
		font-weight: 580;
		margin: 0.65rem 0 0.5rem;
	}
	.principles p {
		font-size: 0.75rem;
		line-height: 1.65;
		color: var(--knead-text-secondary);
		margin: 0;
		max-width: 28ch;
	}
	footer {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
		border-top: 1px solid var(--knead-border);
		padding: 1.25rem 0 1.5rem;
		color: var(--knead-text-secondary);
		font-size: 0.67rem;
	}
	footer a {
		font-size: inherit;
	}
	.footer-dot {
		margin: 0 0.3rem;
	}
	button:focus-visible,
	a:focus-visible,
	input:focus-visible,
	select:focus-visible,
	summary:focus-visible {
		outline: 2px solid var(--knead-focus);
		outline-offset: 3px;
	}
	@media (max-width: 960px) {
		.workspace {
			grid-template-columns: minmax(0, 1fr) 270px;
			gap: 1rem;
		}
		.stage {
			padding: min(1.15rem, 20px);
		}
		.build-label {
			display: none;
		}
		.intro-note {
			width: 210px;
		}
	}
	@media (max-width: 780px) {
		.workspace {
			grid-template-columns: 1fr;
		}
		.intro {
			padding: 2.5rem 0 2rem;
		}
		.controls {
			padding: min(1.35rem, 24px);
		}
		.field-grid {
			grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		}
		.theme-options {
			grid-template-columns: 1fr 1fr;
		}
		.principles {
			gap: 1.3rem;
		}
	}
	@media (max-width: 540px) {
		.masthead {
			min-height: 74px;
			gap: 1rem;
			flex-wrap: wrap;
			padding: 0.9rem 0;
		}
		nav {
			gap: 1rem;
			width: 100%;
			margin: 0;
		}
		.intro {
			grid-template-columns: 1fr;
			gap: 1.5rem;
		}
		.intro-note {
			width: auto;
		}
		.intro-note p {
			display: none;
		}
		.intro-note > span br {
			display: none;
		}
		.intro-note > span {
			font-size: 0.77rem;
		}
		.stage {
			padding: min(0.9rem, 16px);
			border-radius: 1.3rem;
		}
		.stage-heading {
			gap: 0.5rem;
		}
		.stage-heading h2 {
			font-size: 0.95rem;
		}
		.principles {
			grid-template-columns: 1fr;
			padding: 1.8rem 0;
			gap: 1.4rem;
		}
		.principles article {
			display: grid;
			grid-template-columns: 20px 1fr;
			column-gap: 0.65rem;
		}
		.principles h2 {
			margin: 0 0 0.35rem;
		}
		.principles p {
			grid-column: 2;
			max-width: 45ch;
		}
		.theme-options {
			grid-template-columns: 1fr;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(html) {
			scroll-behavior: auto;
		}
	}
</style>
