import type { WeatherCondition } from './conditions.js';

/**
 * One weather icon, as `@kneadui/core/weather/icons/<condition>` exports it: Meteocons' line
 * drawing, its animated form bounded to three cycles and its still twin. Import each icon on its
 * own and pass it to WeatherIcon; the markup is Knead's, so treat the object as opaque.
 */
export interface WeatherIconDefinition {
	/** Meteocons' name for the condition, such as `partly-cloudy-day-rain`. */
	readonly condition: WeatherCondition;
	/** The slowest animation's loop, in ms: one cycle. */
	readonly cycle: number;
	/** How long one play lasts, in ms: three cycles, each part ending on its own loop. */
	readonly duration: number;
	/** The animated SVG, every loop bounded. */
	readonly animated: string;
	/** Meteocons' still twin, shown under reduced and none. */
	readonly still: string;
}
