<script lang="ts">
	import { onMount } from 'svelte';
	import { ThemeProvider, Card, Button, StatusBadge, SegmentedControl, TrendCard } from '$core';
	import type {
		KneadCardTint,
		KneadElevation,
		KneadStarterHue,
		KneadTone,
		KneadTrendLayout
	} from '$core';
	import '$core/styles/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let ready = $state(false);
	let brand = $state<'linen' | 'iris'>('linen');
	onMount(() => {
		ready = true;
	});

	const tones: { tone: KneadTone; title: string; body: string; meta?: string }[] = [
		{ tone: 'neutral', title: 'Today', body: 'Nothing needs you right now.' },
		{ tone: 'info', title: 'Release notes', body: 'A new build is ready to read.' },
		{ tone: 'success', title: 'Backups', body: 'Last night’s backup finished.' },
		{ tone: 'warning', title: 'Disk space', body: 'The media drive is 88% full.' },
		{ tone: 'danger', title: 'Website', body: 'The shop page is not responding.' },
		{
			tone: 'stale',
			title: 'Weather',
			body: 'Light rain, 54°F.',
			meta: 'Last updated 9:41 AM'
		}
	];
	const hues: [KneadStarterHue, string][] = [
		['clay', 'Clay'],
		['rose', 'Rose'],
		['teal', 'Teal'],
		['violet', 'Violet'],
		['moss', 'Moss']
	];
	const elevations: KneadElevation[] = ['resting', 'raised', 'floating'];
	const tints: { tint: KneadCardTint; tone: KneadTone; label: string; body: string }[] = [
		{
			tint: 'header',
			tone: 'danger',
			label: 'Needs you now',
			body: 'The default: a tinted header.'
		},
		{ tint: 'card', tone: 'danger', label: 'Needs you now', body: 'The whole card is tinted.' },
		{ tint: 'none', tone: 'info', label: 'Your call', body: 'Plain: the edge and label carry it.' },
		{ tint: 'none', tone: 'warning', label: 'Worth watching', body: 'Plain, with a muted project.' }
	];
	const modes = ['light', 'dark'] as const;

	// Trend cards: a number, how it moved and its history. Fictional numbers.
	let trendLayout = $state<KneadTrendLayout>('row');
	let trendDays = $state('7');
	const month = [
		1180, 1186, 1190, 1188, 1195, 1199, 1204, 1203, 1210, 1215, 1214, 1220, 1226, 1229, 1231, 1235,
		1238, 1240, 1244, 1247, 1250, 1253, 1255, 1259, 1262, 1266, 1270, 1275, 1280, 1284
	];
	let shown = $derived(trendDays === '7' ? month.slice(-7) : month);
	let rangeLabel = $derived(trendDays === '7' ? 'Last 7 days' : 'Last 30 days');
</script>

<svelte:head><title>Cards — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/">← Back to the interaction lab</a>
	<p class="eyebrow">KNEAD UI / CARDS</p>
	<h1>Cards, tones, hues and elevation.</h1>
	<p>
		Every status tone, starter project hue, tint and elevation step, side by side in light and dark.
		Content is fictional.
	</p>
	<Button onclick={() => (brand = brand === 'linen' ? 'iris' : 'linen')}
		>Change brand · {brand === 'linen' ? 'Linen' : 'Iris'}</Button
	>
	<div class="trend-controls">
		<SegmentedControl
			label="Trend layout"
			options={[
				{ value: 'row', label: 'Rows' },
				{ value: 'tile', label: 'Tiles' }
			]}
			bind:value={trendLayout}
			size="sm"
		/>
		<SegmentedControl
			label="Trend range"
			options={[
				{ value: '7', label: '7 days' },
				{ value: '30', label: '30 days' }
			]}
			bind:value={trendDays}
			size="sm"
		/>
	</div>

	<div class="modes">
		{#each modes as mode (mode)}
			{@const name = mode === 'light' ? 'Light' : 'Dark'}
			<section class="mode" aria-labelledby={`${mode}-title`}>
				<ThemeProvider {brand} {mode} motion="system">
					<div class="panel" data-mode-panel={mode}>
						<h2 id={`${mode}-title`}>{name}</h2>
						<h3>{name} · tones</h3>
						<div class="grid">
							{#each tones as item (item.tone)}
								<Card
									title={`${item.title} (${mode})`}
									tone={item.tone}
									meta={item.meta}
									headingLevel={4}
								>
									<p>{item.body}</p>
								</Card>
							{/each}
						</div>

						<h3>{name} · project hues</h3>
						<div class="grid">
							{#each hues as [hue, label] (hue)}
								<Card title={`Hue: ${hue} (${mode})`} {hue} hueLabel={label} headingLevel={4}>
									<p>Project colour for {label}.</p>
								</Card>
							{/each}
						</div>

						<h3>{name} · tint</h3>
						<div class="grid">
							{#each tints as item (`${item.tint}-${item.tone}`)}
								<Card
									title={`Tint: ${item.tint}, ${item.tone} (${mode})`}
									tone={item.tone}
									tint={item.tint}
									toneLabel={item.label}
									hue="clay"
									hueLabel="Clay"
									meta="Since 8:03 AM"
									headingLevel={4}
								>
									<p>{item.body}</p>
								</Card>
							{/each}
						</div>

						<h3>{name} · elevation</h3>
						<div class="grid">
							{#each elevations as elevation (elevation)}
								<Card title={`Elevation: ${elevation} (${mode})`} {elevation} headingLevel={4}>
									<p>{elevation === 'raised' ? 'The default step.' : `The ${elevation} step.`}</p>
								</Card>
							{/each}
						</div>

						<h3>{name} · trends</h3>
						<div class={trendLayout === 'row' ? 'trend-rows' : 'grid'} data-trends={mode}>
							<TrendCard
								label={`Active subscriptions (${mode})`}
								value="1,284"
								change="Up 37 from last week"
								points={shown}
								pointsLabel={rangeLabel}
								layout={trendLayout}
							/>
							<TrendCard
								label={`AI spend this week (${mode})`}
								value="$214"
								change="Up $46 from last week"
								extra="$468 of $1,000 this month"
								points={[120, 132, 150, 149, 168, 190, 214]}
								pointsLabel={rangeLabel}
								layout={trendLayout}
							/>
							<TrendCard
								label={`Site visits this week (${mode})`}
								value="9,860"
								change="Up 640 from last week"
								extra="Last updated 7:30 AM"
								points={[8900, 9100, 9400, 9300, 9600, 9800, 9860]}
								pointsLabel={rangeLabel}
								layout={trendLayout}
								stale
							/>
							<TrendCard
								label={`New this week (${mode})`}
								empty="Nothing from Stripe yet."
								layout={trendLayout}
							/>
						</div>

						<h3>{name} · composed</h3>
						<div class="grid">
							<Card
								title={`Website status (${mode})`}
								tone="danger"
								hue="clay"
								hueLabel="Clay"
								elevation="floating"
								meta="Checked 2 minutes ago"
								headingLevel={4}
							>
								{#snippet badge()}<StatusBadge label="Down for 6 minutes" tone="error" />{/snippet}
								<p>The status check has failed three times in a row.</p>
								{#snippet actions()}<Button variant="primary">Open status page</Button><Button
										>Snooze</Button
									>{/snippet}
							</Card>
						</div>
					</div>
				</ThemeProvider>
			</section>
		{/each}
	</div>

	<section class="inherited" aria-labelledby="inherited-title">
		<h2 id="inherited-title">Inherited hues</h2>
		<p>
			The outer light provider overrides the Violet starter hue and adds a Garden hue with a colour
			for each mode. The nested dark provider inherits both and applies Garden’s dark colour.
		</p>
		<ThemeProvider
			{brand}
			mode="light"
			hues={{ violet: '#3a7fb7', garden: { light: '#7a6a1f', dark: '#d9c46a' } }}
		>
			<div class="panel" data-inherit-panel="outer">
				<div class="grid">
					<Card title="Outer Violet" hue="violet" hueLabel="Violet" headingLevel={3}>
						<p>Overridden starter hue.</p>
					</Card>
					<Card title="Outer Garden" hue="garden" hueLabel="Garden" headingLevel={3}>
						<p>Light colour.</p>
					</Card>
				</div>
				<ThemeProvider mode="dark">
					<div class="panel nested" data-inherit-panel="nested">
						<div class="grid">
							<Card title="Nested Violet" hue="violet" hueLabel="Violet" headingLevel={3}>
								<p>Inherits the override.</p>
							</Card>
							<Card title="Nested Garden" hue="garden" hueLabel="Garden" headingLevel={3}>
								<p>Dark colour.</p>
							</Card>
							<Card title="Nested Moss" hue="moss" hueLabel="Moss" headingLevel={3}>
								<p>Starter default unless page CSS sets it.</p>
							</Card>
						</div>
					</div>
				</ThemeProvider>
			</div>
		</ThemeProvider>
	</section>
</main>

<style>
	main {
		max-inline-size: 80rem;
		margin: 0 auto;
		padding: 1.5rem 1rem 3rem;
		font-family: system-ui, sans-serif;
		line-height: 1.6;
		color: #292620;
	}
	h1 {
		font-size: clamp(1.8rem, 4vw, 2.6rem);
		line-height: 1.15;
		letter-spacing: -0.03em;
		margin: 0.25rem 0 0.5rem;
	}
	.eyebrow {
		margin: 1.5rem 0 0;
		font-size: 0.75rem;
		font-weight: 650;
		letter-spacing: 0.08em;
		color: #5c564e;
	}
	.modes {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 30rem), 1fr));
		gap: 1rem;
		margin-block-start: 1.5rem;
	}
	.mode {
		min-inline-size: 0;
	}
	.panel {
		padding: 1rem;
		border-radius: 1.25rem;
		background: var(--knead-surface-desk);
		color: var(--knead-text);
	}
	.panel h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	h3 {
		margin: 1rem 0 0.5rem;
		font-size: 0.8rem;
		font-weight: 650;
		color: var(--knead-text-secondary);
	}
	.inherited {
		margin-block-start: 2rem;
	}
	.inherited > h2 {
		font-size: 1.4rem;
		margin: 0;
	}
	.nested {
		margin-block-start: 1rem;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
		gap: 1rem;
	}
	.grid p {
		margin: 0;
	}
	.trend-rows {
		display: grid;
		gap: 0.5rem;
	}
	.trend-controls {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		margin-block-start: 1rem;
	}
</style>
