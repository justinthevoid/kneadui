<script module lang="ts">
	import type { WeatherIconDefinition } from '../weather/definition.js';

	/** WeatherIcon's props. */
	export interface WeatherIconProps {
		/**
		 * An imported weather icon: `import rain from '@kneadui/core/weather/icons/rain'`. Import
		 * each on its own; a new icon (a condition change) plays again.
		 */
		icon: WeatherIconDefinition;
		/**
		 * The condition in words, such as "Light rain". Without one (or with only whitespace) the
		 * icon is decorative and hidden from assistive technology.
		 */
		label?: string;
		/** Width and height in px, 48 or more (a smaller value draws at 48). Default 48. */
		size?: number;
		class?: string;
	}

	/** Meteocons' line style needs illustration size: below this its 4/128 strokes thin out. */
	export const minimumWeatherIconSize = 48;
	/** WeatherIcon's placeholder for an instance's id prefix, as scripts/weather-icons.mjs writes it. */
	const ID_TOKEN = /__knead_wx__/g;
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { allowedFor, useMotion } from '../motion/motion.svelte.js';

	/** What counts as the control around an icon: its hover and keyboard focus play it. */
	const controlSelector =
		'button, a[href], summary, label, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [tabindex]:not([tabindex="-1"])';

	let {
		icon,
		label,
		size = minimumWeatherIconSize,
		class: className = ''
	}: WeatherIconProps = $props();

	const uid = $props.id();
	const motion = useMotion();
	const name = $derived(label?.trim() || undefined);
	const drawn = $derived(Math.max(minimumWeatherIconSize, Number.isFinite(size) ? size : 0));

	// Whether the DOM lets this icon move: a restricting [data-knead-theme][data-motion] ancestor
	// holds it still even where the context allows. False until mounted, so nothing plays early.
	let placeAllows = $state(false);
	const moving = $derived(motion.allowed && placeAllows);
	/** The play running now, counted so each play draws a fresh SVG with its own timeline. */
	let play = $state(0);
	let playing = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const withIds = (markup: string) => markup.replace(ID_TOKEN, `${uid}-`);
	// At rest, and always under reduced and none, Meteocons' still twin: its drawn pose, with every
	// drop and flake in place (the animated drawing's own base frame hides some of them).
	const markup = $derived(withIds(moving && playing ? icon.animated : icon.still));

	function stop() {
		clearTimeout(timer);
		timer = undefined;
		playing = false;
	}

	/** Plays three cycles from the start, unless a play is running or motion is restricted. */
	function start(root: Element) {
		if (playing || !allowedFor(motion, root)) return;
		play += 1;
		playing = true;
		clearTimeout(timer);
		timer = setTimeout(stop, icon.duration);
	}

	function focusVisible(element: Element): boolean {
		try {
			return element.matches(':focus-visible');
		} catch {
			return false;
		}
	}

	/** Re-reads the DOM ceiling whenever the policy changes; restricted, a play ends at once. */
	function gate(root: HTMLSpanElement) {
		void motion.policy;
		placeAllows = allowedFor(motion, root);
		if (!placeAllows) untrack(stop);
	}

	/** Plays on arrival and on every new icon (a condition change). */
	function arrival(root: HTMLSpanElement) {
		void icon;
		untrack(() => {
			stop();
			start(root);
		});
		return stop;
	}

	/** Plays on the control's hover and keyboard focus; a trigger during a play doesn't restart it. */
	function triggers(root: HTMLSpanElement) {
		const control = root.closest<HTMLElement>(controlSelector) ?? root;
		const enter = () => start(root);
		const focusIn = (event: FocusEvent) => {
			if (event.target instanceof Element && focusVisible(event.target)) start(root);
		};
		control.addEventListener('pointerenter', enter);
		control.addEventListener('focusin', focusIn);
		return () => {
			control.removeEventListener('pointerenter', enter);
			control.removeEventListener('focusin', focusIn);
		};
	}
</script>

<span
	{@attach gate}
	{@attach arrival}
	{@attach triggers}
	class={['knead-weather-icon', className]}
	data-knead="weather-icon"
	data-condition={icon.condition}
	data-state={!moving ? 'still' : playing ? 'playing' : 'resting'}
	role={name ? 'img' : undefined}
	aria-label={name}
	aria-hidden={name ? undefined : 'true'}
	style:inline-size="{drawn}px"
	style:block-size="{drawn}px"
>
	{#key play}
		<!-- Knead's own generated markup (scripts/weather-icons.mjs), never app or user input. -->
		<span class="drawing" aria-hidden="true">{@html markup}</span>
	{/key}
</span>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-weather-icon {
			display: inline-flex;
			flex: none;
			line-height: 0;
		}
		.drawing {
			display: block;
			inline-size: 100%;
			block-size: 100%;
		}
		.drawing :global(svg) {
			display: block;
			inline-size: 100%;
			block-size: 100%;
		}
		/* Meteocons' line style draws clouds and mist in pale blue-greys made for a dark ground. On a
		   light ground they darken to --knead-weather-cloud, so the cloud keeps its outline. */
		:global([data-mode='light']) .drawing :global(:is([fill='#E6EFFC' i], [fill='#D6DFE9' i])) {
			fill: var(--knead-weather-cloud, #64748b);
		}
		:global([data-mode='light'])
			.drawing
			:global(:is([stroke='#E2E8F0' i], [stroke='#D6DFE9' i], [stroke='#E6EFFC' i])) {
			stroke: var(--knead-weather-cloud, #64748b);
		}
	}
</style>
