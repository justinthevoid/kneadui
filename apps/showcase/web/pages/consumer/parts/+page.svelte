<script lang="ts">
	import { onMount } from 'svelte';
	import { Button as RootButton, Card as RootCard, ThemeProvider } from '@kneadui/core';
	import { Button, type ButtonProps } from '@kneadui/core/button';
	import { Card, type CardProps } from '@kneadui/core/card';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	// Not linked from the other lab pages, so their screenshots stay as they are.
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	let dark = $state(false);
	let presses = $state(0);
	let disabledPresses = $state(0);
	let busy = $state(true);
	let busyPresses = $state(0);
	let settingsPresses = $state(0);
	let submits = $state(0);
	let plainPresses = $state(0);
	let actionPresses = $state<string[]>([]);
	let buttonRef = $state<HTMLElement | null>(null);
	let cardRef = $state<HTMLElement | null>(null);

	// Props typed from the sub-paths' exports; headingLevel 9 is out of range on purpose.
	const outOfRange = { headingLevel: 9 } as unknown as Pick<CardProps, 'headingLevel'>;
	const saveProps = { variant: 'primary' } satisfies ButtonProps;
</script>

<svelte:head><title>Button and Card parts — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Button and Card, from their own sub-paths.</h1>
	<p>Built-package fixtures with fictional values. Nothing here connects to a service.</p>

	<ul class="facts">
		<li data-testid="same-button">Same Button: {Button === RootButton}</li>
		<li data-testid="same-card">Same Card: {Card === RootCard}</li>
		<li data-testid="button-ref">Button ref: {buttonRef?.tagName.toLowerCase() ?? 'none'}</li>
		<li data-testid="card-ref">Card ref: {cardRef?.tagName.toLowerCase() ?? 'none'}</li>
	</ul>

	<ThemeProvider brand="linen" mode={dark ? 'dark' : 'light'} motion="system">
		<div class="example" data-example="parts">
			<div class="row" role="group" aria-label="Page settings">
				<Button onclick={() => (dark = !dark)}>Toggle color mode</Button>
				<Button onclick={() => (busy = !busy)}>Toggle busy</Button>
			</div>

			<section aria-labelledby="buttons-heading">
				<h2 id="buttons-heading">Buttons</h2>
				<div class="row">
					<Button bind:ref={buttonRef} onclick={() => presses++}>Count</Button>
					<Button disabled onclick={() => disabledPresses++}>Unavailable</Button>
					<Button {...saveProps} {busy} onclick={() => busyPresses++}>Save</Button>
					<Button iconOnly aria-label="Settings" onclick={() => settingsPresses++}>
						<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="currentColor">
							<circle cx="8" cy="8" r="3" />
							<path d="M7 0h2v3H7zM7 13h2v3H7zM0 7h3v2H0zM13 7h3v2h-3z" />
						</svg>
					</Button>
				</div>
				<p class="readout" data-testid="presses">Count presses: {presses}</p>
				<p class="readout" data-testid="disabled-presses">Unavailable presses: {disabledPresses}</p>
				<p class="readout" data-testid="busy-presses">Save presses: {busyPresses}</p>
				<p class="readout" data-testid="settings-presses">Settings presses: {settingsPresses}</p>

				<form
					aria-label="Message"
					onsubmit={(event) => {
						event.preventDefault();
						submits++;
					}}
				>
					<label>Message <input name="message" value="Hello" /></label>
					<Button onclick={() => plainPresses++}>Preview</Button>
					<Button type="submit" variant="primary">Send</Button>
				</form>
				<p class="readout" data-testid="submits">Submits: {submits}</p>
				<p class="readout" data-testid="plain-presses">Preview presses: {plainPresses}</p>
			</section>

			<section aria-labelledby="cards-heading">
				<h2 id="cards-heading">Cards</h2>
				<Button>Before the cards</Button>
				<Card
					bind:ref={cardRef}
					title="Disk space"
					headingLevel={3}
					tone="warning"
					meta="Checked 9:41 AM"
				>
					<p>Drive C: is 92% full on a fictional device.</p>
					{#snippet actions()}
						<Button variant="primary" onclick={() => actionPresses.push('Clean up')}
							>Clean up</Button
						>
						<Button variant="quiet" onclick={() => actionPresses.push('Later')}>Later</Button>
					{/snippet}
				</Card>
				<p class="readout" data-testid="action-presses">
					Actions: {actionPresses.join(', ') || 'none'}
				</p>
				<Card
					title="Custom attributes"
					class="lab-extra"
					id="custom-card"
					data-testid="custom-card"
					data-knead="override"
					aria-labelledby="nowhere"
				>
					<p>Class, id and a test id land on the section; Card's own attributes win.</p>
				</Card>
				<Card title="Clamped heading" id="clamped-card" {...outOfRange}>
					<p>An out-of-range heading level renders as h6.</p>
				</Card>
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
	.facts {
		padding-inline-start: 1.25rem;
	}
	.row,
	form {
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
		background: var(--knead-surface-desk);
		color: var(--knead-text);
	}
	section {
		display: grid;
		gap: 0.75rem;
		justify-items: start;
	}
	section > :global([data-knead='card']) {
		justify-self: stretch;
	}
	h2 {
		margin: 0;
		font-size: 1.25rem;
	}
	.readout {
		margin: 0;
	}
	:global(.lab-extra) {
		outline: 2px dashed var(--knead-border);
	}
</style>
