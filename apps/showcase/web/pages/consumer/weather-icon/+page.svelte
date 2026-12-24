<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, ThemeProvider, type MotionPreference } from '@kneadui/core';
	import { WeatherIcon } from '@kneadui/core/weather';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import cloudy from '@kneadui/core/weather/icons/cloudy';
	import fog from '@kneadui/core/weather/icons/fog';
	import rain from '@kneadui/core/weather/icons/rain';

	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	let preference = $state<MotionPreference>('system');
	let raining = $state(false);
	let mounted = $state(true);
</script>

<svelte:head><title>Weather icon — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Weather that plays, then rests.</h1>
	<p>
		Built-package fixtures for <code>@kneadui/core/weather</code>: Meteocons' line icons, imported
		one condition at a time. Each plays three cycles when it arrives, on its control's hover or
		keyboard focus and when the condition changes, then rests. It never loops, and under reduced or
		no motion it shows Meteocons' still icon.
	</p>
	<div class="settings" role="group" aria-label="Fixture settings">
		<label for="motion-preference">Motion preference</label>
		<select id="motion-preference" bind:value={preference}>
			<option value="system">System</option>
			<option value="reduced">Reduced</option>
			<option value="none">None</option>
		</select>
		<button type="button" data-testid="change-condition" onclick={() => (raining = !raining)}
			>Change the condition</button
		>
		<button type="button" data-testid="mount-toggle" onclick={() => (mounted = !mounted)}
			>{mounted ? 'Unmount' : 'Mount'} the playing icon</button
		>
	</div>

	<ThemeProvider motion={preference} mode="light">
		<div class="fixtures">
			<section data-testid="labelled" aria-label="Labelled">
				<WeatherIcon icon={cloudy} label="Cloudy" />
			</section>
			<section data-testid="decorative" aria-label="Decorative">
				<WeatherIcon icon={cloudy} size={24} />
			</section>
			<section data-testid="changing" aria-label="A condition that changes">
				<WeatherIcon icon={raining ? rain : fog} label={raining ? 'Rain' : 'Fog'} />
			</section>
			<section data-testid="in-button" aria-label="In a button">
				<Button data-testid="forecast"><WeatherIcon icon={fog} />Forecast</Button>
			</section>
			<section data-testid="unmount" aria-label="Unmount while playing">
				{#if mounted}
					<WeatherIcon icon={cloudy} size={64} />
				{/if}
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
