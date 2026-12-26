<script lang="ts">
	import { Button, Card, useKneadTheme } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import { Icon } from '@kneadui/core/icon';
	import Bell from '@jis3r/icons/icons/bell';
	import History from '@jis3r/icons/icons/history';
	import LayoutGrid from '@jis3r/icons/icons/layout-grid';
	import Minus from '@jis3r/icons/icons/minus';
	import Plus from '@jis3r/icons/icons/plus';
	import RefreshCw from '@jis3r/icons/icons/refresh-cw';
	import RotateCcw from '@jis3r/icons/icons/rotate-ccw';
	import Pin from '@lucide/svelte/icons/pin';
	import { WeatherIcon } from '@kneadui/core/weather';
	import MotionLook from './MotionLook.svelte';
	import clearDay from '@kneadui/core/weather/icons/clear-day';
	import partlyCloudyDayRain from '@kneadui/core/weather/icons/partly-cloudy-day-rain';
	import rain from '@kneadui/core/weather/icons/rain';
	import snow from '@kneadui/core/weather/icons/snow';
	import thunderstormsDayRain from '@kneadui/core/weather/icons/thunderstorms-day-rain';

	let {
		ondashboard,
		onreviewdesk,
		onhome
	}: { ondashboard: () => void; onreviewdesk: () => void; onhome: () => void } = $props();

	/** DESIGN.md's three steps of one ink. */
	const inks = [
		{ token: '--knead-text', name: 'Text' },
		{ token: '--knead-text-secondary', name: 'Secondary' },
		{ token: '--knead-text-tertiary', name: 'Tertiary' }
	];
	const toneSamples = ['info', 'success', 'warning', 'danger', 'neutral'] as const;

	/** DESIGN.md's type roles, each with a line in its own voice. */
	const typeRoles = [
		{ name: 'eyebrow', sample: 'GARDEN' },
		{ name: 'date', sample: 'Thursday 3 December' },
		{ name: 'headline', sample: 'A quiet morning, one thing needs you.' },
		{ name: 'section', sample: 'Needs you' },
		{ name: 'title', sample: 'Renew the domain' },
		{ name: 'body', sample: 'It lapses on Friday; the card on file has expired.' },
		{ name: 'meta', sample: '09:40 · 2 hours ago' },
		{ name: 'label', sample: 'RAIN' },
		{ name: 'number-xl', sample: '18°' },
		{ name: 'number-l', sample: '14 of 40' },
		{ name: 'number-m', sample: '1,024' }
	];
	const corners = ['inner', 'element', 'container', 'page', 'full'];
	/** Reads a role's size, weight and, where it has them, tracking and leading. */
	const roleStyle = (role: string) =>
		[
			`font-size: var(--knead-type-${role}-size)`,
			`font-weight: var(--knead-type-${role}-weight)`,
			`letter-spacing: var(--knead-type-${role}-tracking, normal)`,
			`line-height: var(--knead-type-${role}-leading, 1.2)`
		].join('; ');

	const port = useKneadHost();
	const theme = useKneadTheme();

	/** The layers a card can sit at, with DESIGN.md's "Used for" line. */
	const layers = [
		{ elevation: 'resting', title: 'Resting', meta: 'Cards and widgets at rest' },
		{
			elevation: 'raised',
			title: 'Raised',
			meta: 'The one thing that needs you now; a widget under the pointer or focus'
		},
		{
			elevation: 'floating',
			title: 'Floating',
			meta: 'Opened panels, popovers, sheets, toasts, the edit controls; a widget being dragged'
		}
	] as const;

	type Layer = (typeof layers)[number]['elevation'];

	/** DESIGN.md's icons: Moving Icons where the motion means something, Lucide where it holds still. */
	const icons = [
		{ name: 'layout-grid', icon: LayoutGrid, animated: true },
		{ name: 'minus', icon: Minus, animated: true },
		{ name: 'plus', icon: Plus, animated: true },
		{ name: 'rotate-ccw', icon: RotateCcw, animated: true },
		{ name: 'history', icon: History, animated: true },
		{ name: 'bell', icon: Bell, animated: true },
		{ name: 'refresh-cw', icon: RefreshCw, animated: true },
		{ name: 'pin', icon: Pin, animated: false }
	] as const;

	/** A few of Meteocons' conditions, at the weather widget's small size (DESIGN.md: 76px at S). */
	const weather = [
		{ name: 'Sunny', icon: clearDay },
		{ name: 'Showers', icon: partlyCloudyDayRain },
		{ name: 'Rain', icon: rain },
		{ name: 'Snow', icon: snow },
		{ name: 'Thunderstorms', icon: thunderstormsDayRain }
	];

	let view: HTMLElement | undefined = $state();
	/** What each card shows, read from its computed surface and its layer's grain token. */
	let readings: Partial<Record<Layer, { surface: string; grain: string }>> = $state({});

	/** A computed colour as #rrggbb, through a 1x1 canvas so any syntax reads the same. */
	function hex(color: string): string {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const context = canvas.getContext('2d', { willReadFrequently: true });
		if (!context) return color;
		context.fillStyle = '#000000';
		context.fillStyle = color;
		context.fillRect(0, 0, 1, 1);
		const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
		return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
	}

	// Read again whenever the host's theme or colours change, after the provider has repainted.
	$effect(() => {
		void port.theme;
		void port.colors;
		void theme.resolvedMode;
		if (!view) return;
		const next: typeof readings = {};
		for (const { elevation } of layers) {
			const card = view.querySelector<HTMLElement>(`[data-look-layer="${elevation}"]`);
			if (!card) continue;
			const style = getComputedStyle(card);
			next[elevation] = {
				surface: hex(style.backgroundColor),
				grain: style.getPropertyValue(`--knead-grain-${elevation}`).trim() || '0'
			};
		}
		readings = next;
	});
</script>

<!-- The house look, one section per part of it. Later stories append their own data-look-section. -->
<div class="look" data-look-view bind:this={view}>
	<p class="intro">
		The desk is the page: lit from the top left, with a still grain. Cards rest on it, the one that
		needs you is raised, and anything opened floats.
	</p>
	<div class="desk-sample" data-look-desk-sample aria-hidden="true"></div>

	<section class="section" data-look-section="elevation" aria-labelledby="look-elevation">
		<h2 id="look-elevation">Elevation and light</h2>
		<div class="layers">
			{#each layers as layer (layer.elevation)}
				{@const reading = readings[layer.elevation]}
				<Card
					title={layer.title}
					meta={layer.meta}
					elevation={layer.elevation}
					tint="none"
					headingLevel={3}
					data-look-layer={layer.elevation}
				>
					<div class="sample" data-look-sample aria-hidden="true"></div>
					<p class="reading" data-look-reading>
						{#if reading}
							Surface {reading.surface}, grain {reading.grain}
						{:else}
							Reading the surface…
						{/if}
					</p>
				</Card>
			{/each}
		</div>
	</section>

	<section class="section" data-look-section="colour" aria-labelledby="look-colour">
		<h2 id="look-colour">Colour</h2>
		<p class="note">
			One ink in three steps, hairlines in the same warm ink, and five tones that mean something.
			The island is dark in light and dark mode alike.
		</p>
		<div class="inks">
			{#each inks as ink (ink.token)}
				<span class="ink" data-look-ink={ink.token} style:color="var({ink.token})">{ink.name}</span>
			{/each}
		</div>
		<div class="lines" aria-hidden="true">
			<span class="line" data-look-line="border"></span>
			<span class="line rule" data-look-line="rule"></span>
			<span class="well" data-look-line="sunk"></span>
		</div>
		<div class="tones">
			{#each toneSamples as tone (tone)}
				<span class="tone" data-look-tone={tone} style:color="var(--knead-tone-{tone}-text)"
					>{tone}</span
				>
			{/each}
			<span class="pill" data-look-danger-pill>Delete</span>
		</div>
		<div class="island" data-look-island>
			<span class="island-title">Now playing</span>
			<span class="island-secondary">2:14 left</span>
			<span class="island-track" aria-hidden="true"><span></span></span>
		</div>
	</section>

	<section class="section" data-look-section="type" aria-labelledby="look-type">
		<h2 id="look-type">Type and corners</h2>
		<p class="note">
			Figtree, on an 18px base at ratio 1.2 (15px on a phone). Numbers and times use tabular
			figures.
		</p>
		<div class="roles">
			{#each typeRoles as role (role.name)}
				<p class="role" data-look-role={role.name} style={roleStyle(role.name)}>{role.sample}</p>
			{/each}
		</div>
		<div class="corners" aria-hidden="true">
			{#each corners as corner (corner)}
				<span
					class="corner"
					data-look-corner={corner}
					style:border-radius="var(--knead-radius-{corner})">{corner}</span
				>
			{/each}
		</div>
	</section>

	<MotionLook />

	<section class="section" data-look-section="icons" aria-labelledby="look-icons">
		<h2 id="look-icons">Icons</h2>
		<p class="note">
			Lucide draws every icon. Seven of these move, from Moving Icons, once on hover or keyboard
			focus; pin holds still. Under reduced motion, or none, they all hold still.
		</p>
		<div class="icons">
			{#each icons as item (item.name)}
				<Button data-look-icon={item.name}>
					<Icon icon={item.icon} animated={item.animated} />{item.name}
				</Button>
			{/each}
			<span class="labelled" data-look-labelled>
				<Icon icon={Pin} label="Pinned" />
				<span aria-hidden="true">A pin on its own, read as “Pinned”</span>
			</span>
		</div>
	</section>

	<section class="section" data-look-section="weather" aria-labelledby="look-weather">
		<h2 id="look-weather">Weather</h2>
		<p class="note">
			Meteocons draws the weather. Each icon plays three cycles when it arrives and again on hover
			or keyboard focus, then rests; it never loops. Under reduced motion, or none, it shows
			Meteocons' still icon.
		</p>
		<div class="weather">
			{#each weather as item (item.name)}
				<button type="button" class="condition" data-look-weather={item.icon.condition}>
					<WeatherIcon icon={item.icon} size={76} />
					<span>{item.name}</span>
				</button>
			{/each}
		</div>
	</section>

	<section class="section" data-look-section="templates" aria-labelledby="look-templates">
		<h2 id="look-templates">Templates</h2>
		<p class="note">A whole screen to start an app from, shown in the whole frame.</p>
		<div class="icons">
			<Button onclick={ondashboard}>Open the dashboard</Button>
			<span data-open-review-desk>
				<Button onclick={onreviewdesk}>Open the review desk</Button>
			</span>
			<span data-open-home>
				<Button onclick={onhome}>Open the home</Button>
			</span>
		</div>
	</section>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered. The view scrolls within itself where the frame is too short. */
	.look {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--knead-space-4, 1rem);
		min-block-size: 0;
		/* Reach out over the root's padding, so the cards' shadows aren't cut at the view's edge. */
		margin-inline: calc(-1 * var(--knead-space-4, 1rem));
		padding: 0 var(--knead-space-4, 1rem) var(--knead-space-6, 1.5rem);
		overflow-x: hidden;
		overflow-y: auto;
		overscroll-behavior: contain;
		container-type: inline-size;
	}

	.intro {
		max-inline-size: 60ch;
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
	}

	/* An empty patch of desk, for the eye and for the screenshot test. */
	.desk-sample {
		flex: none;
		inline-size: 100%;
		block-size: 3rem;
	}

	.section {
		display: grid;
		gap: var(--knead-space-3, 0.75rem);
	}

	h2 {
		margin: 0;
		font-size: 1.125rem;
	}

	.layers {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		align-items: start;
		/* Wide enough that the floating card's 90px ambient shadow clears its neighbour. */
		gap: var(--knead-space-5, 1.25rem) 6rem;
	}

	@container (max-width: 640px) {
		.layers {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	/* An empty patch of the card's own surface. */
	.sample {
		min-inline-size: 6rem;
		block-size: 4rem;
	}

	.note {
		max-inline-size: 60ch;
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
		font-size: 0.875rem;
	}

	.icons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--knead-space-2, 0.5rem);
	}

	.weather {
		display: flex;
		flex-wrap: wrap;
		gap: var(--knead-space-2, 0.5rem);
	}

	.condition {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		gap: var(--knead-space-1, 0.25rem);
		padding: var(--knead-space-2, 0.5rem) var(--knead-space-3, 0.75rem);
		border: 1px solid var(--knead-border, CanvasText);
		border-radius: var(--knead-radius-container, 0.5rem);
		background: var(--knead-surface-resting, Canvas);
		box-shadow: var(--knead-elevation-resting, none);
		color: inherit;
		font: inherit;
		font-size: 0.8125rem;
		cursor: pointer;
	}

	.condition:focus-visible {
		outline: 2px solid var(--knead-focus, Highlight);
		outline-offset: 2px;
	}

	.labelled {
		display: inline-flex;
		align-items: center;
		gap: var(--knead-space-2, 0.5rem);
		color: var(--knead-text-secondary, GrayText);
		font-size: 0.8125rem;
	}

	.reading {
		margin: var(--knead-space-2, 0.5rem) 0 0;
		color: var(--knead-text-secondary, GrayText);
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
	}
	.inks,
	.tones {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--knead-space-3, 0.75rem);
	}

	.ink {
		font-size: 1rem;
	}

	.lines {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 6rem));
		gap: var(--knead-space-3, 0.75rem);
	}

	.line {
		block-size: 2rem;
		border-block-end: 1px solid var(--knead-border, CanvasText);
	}

	.line.rule {
		border-block-end-color: var(--knead-rule, CanvasText);
	}

	.well {
		block-size: 2rem;
		border-radius: var(--knead-radius-element, 0.375rem);
		background: var(--knead-surface-sunk, Canvas);
	}

	.tone {
		font-size: 0.875rem;
		font-weight: 600;
		text-transform: capitalize;
	}

	.pill {
		padding: 0.125rem var(--knead-space-2, 0.5rem);
		border-radius: 999px;
		background: var(--knead-tone-danger-text, CanvasText);
		color: var(--knead-tone-danger-on, Canvas);
		font-size: 0.8125rem;
		font-weight: 600;
	}

	.island {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--knead-space-3, 0.75rem);
		max-inline-size: 24rem;
		padding: var(--knead-space-2, 0.5rem) var(--knead-space-4, 1rem);
		border-radius: 999px;
		background: var(--knead-island-surface, Canvas);
		color: var(--knead-island-text, CanvasText);
		font-size: 0.875rem;
	}

	.island-secondary {
		color: var(--knead-island-text-secondary, CanvasText);
	}

	.island-track {
		flex: 1;
		min-inline-size: 4rem;
		block-size: 4px;
		border-radius: 2px;
		background: var(--knead-island-track, GrayText);
	}

	.island-track span {
		display: block;
		inline-size: 40%;
		block-size: 100%;
		border-radius: inherit;
		background: var(--knead-island-accent, Highlight);
	}
	.roles {
		display: grid;
		gap: var(--knead-space-2, 0.5rem);
	}

	.role {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.role:is([data-look-role^='number'], [data-look-role='meta']) {
		font-variant-numeric: var(--knead-font-numeric, tabular-nums);
	}

	.corners {
		display: flex;
		flex-wrap: wrap;
		gap: var(--knead-space-3, 0.75rem);
	}

	.corner {
		display: grid;
		place-items: center;
		inline-size: 6rem;
		block-size: 4rem;
		border: 1px solid var(--knead-border, CanvasText);
		background: var(--knead-surface-resting, Canvas);
		color: var(--knead-text-tertiary, GrayText);
		font-size: var(--knead-type-label-size, 0.75rem);
	}
</style>
