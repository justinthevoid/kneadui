// @kneadui/core/weather: WeatherIcon on its own sub-path (AD-20). The entry imports no icon: an app
// imports each condition it draws from @kneadui/core/weather/icons/<condition> and passes it in.
export { default as WeatherIcon, minimumWeatherIconSize } from '../components/WeatherIcon.svelte';
export type { WeatherIconProps } from '../components/WeatherIcon.svelte';
export type { WeatherIconDefinition } from '../weather/definition.js';
export { weatherConditions } from '../weather/conditions.js';
export type { WeatherCondition } from '../weather/conditions.js';
