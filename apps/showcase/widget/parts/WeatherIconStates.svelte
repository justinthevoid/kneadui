<script lang="ts">
	import { Button } from '@kneadui/core';
	import { WeatherIcon } from '@kneadui/core/weather';
	import partlyCloudyDayRain from '@kneadui/core/weather/icons/partly-cloudy-day-rain';
	import rain from '@kneadui/core/weather/icons/rain';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<WeatherIcon icon={partlyCloudyDayRain} />
	<WeatherIcon icon={rain} />
{:else}
	<State name="playing"><WeatherIcon icon={partlyCloudyDayRain} size={64} /></State>
	<State name="labelled"><WeatherIcon icon={rain} label="Light rain from 1 PM" /></State>
	<State name="in-a-button">
		<Button><WeatherIcon icon={rain} />Rain</Button>
	</State>
{/if}
