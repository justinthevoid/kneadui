<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { WeatherIcon } from '@kneadui/core/weather';
	import clearDay from '@kneadui/core/weather/icons/clear-day';
	import rain from '@kneadui/core/weather/icons/rain';

	let raining = $state(true);
</script>

<WeatherIcon icon={raining ? rain : clearDay} label={raining ? 'Rain' : 'Clear'} size={76} />
<Button size="sm" onclick={() => (raining = !raining)}>Change the weather</Button>
