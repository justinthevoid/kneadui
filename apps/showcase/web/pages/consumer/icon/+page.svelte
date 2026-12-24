<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, ThemeProvider, type MotionPreference } from '@kneadui/core';
	import { Icon } from '@kneadui/core/icon';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import Bell from '@jis3r/icons/icons/bell';
	import MovingPlus from '@jis3r/icons/icons/plus';
	import Pin from '@lucide/svelte/icons/pin';
	import Plus from '@lucide/svelte/icons/plus';

	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	let preference = $state<MotionPreference>('system');
	let playingMounted = $state(true);
</script>

<svelte:head><title>Icon — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>One Icon.</h1>
	<p>
		Built-package fixtures for <code>@kneadui/core/icon</code>: Lucide still, Moving Icons animated.
		An icon is silent unless it has a label, and an animated one plays on its control's hover and
		keyboard focus only while motion is allowed.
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
			data-testid="unmount-toggle"
			onclick={() => (playingMounted = !playingMounted)}
			>{playingMounted ? 'Unmount' : 'Mount'} the playing icon</button
		>
	</div>

	<ThemeProvider motion={preference} mode="light">
		<div class="fixtures">
			<section data-testid="decorative" aria-label="Decorative">
				<Icon icon={Plus} />
			</section>
			<section data-testid="labelled" aria-label="Labelled">
				<Icon icon={Bell} animated label="Alerts" />
			</section>
			<section data-testid="in-button" aria-label="In a button">
				<Button data-testid="alerts"><Icon icon={Bell} animated />Alerts</Button>
			</section>
			<section data-testid="forwards" aria-label="Forwards-filled in a button">
				<Button data-testid="add"><Icon icon={MovingPlus} animated />Add</Button>
			</section>
			<section data-testid="still" aria-label="Still in a button">
				<Button data-testid="pin"><Icon icon={Pin} />Pin</Button>
			</section>
			<section data-testid="unmount" aria-label="Unmount while playing">
				{#if playingMounted}
					<Button data-testid="unmount-target"><Icon icon={Bell} animated />Ring</Button>
				{/if}
			</section>
			<section data-testid="from-code" aria-label="Played from code">
				<Icon icon={Bell} animated animate />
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
	.settings,
	.fixtures {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		align-items: center;
	}
	.settings select,
	.settings button {
		min-block-size: 2.75rem;
		font: inherit;
	}
	.fixtures {
		margin-top: 1rem;
		padding: 1rem;
	}
</style>
