<script lang="ts">
	// The public board against a stub host, from the built packages only. `?host=` picks the stub,
	// `?width=` and `?height=` lay another recorded size over it and `?inset=` another inset; `none`
	// is core's plain-web default. `?edit=on` offers edit mode, with the page's header around its
	// controls, `?save=` says how the page answers a new layout, `?display=inline` puts it in a card the
	// host can open full screen (with `?height=none`, one that gives no height), and `?cache=on` keeps
	// edits through the cache helper, which finds what `?cached=` says is already there. With `?outcome=on` the app also says how saving goes:
	// pending with each edit, then what the test says. Everything on it is synthetic.
	import { onMount, untrack, type Snippet } from 'svelte';
	import {
		Dialog,
		ThemeProvider,
		WidgetBoard as RootWidgetBoard,
		type Outcome
	} from '@kneadui/core';
	import { setKneadHost, useKneadHost } from '@kneadui/core/host';
	import {
		WidgetBoard,
		createWidgetBoardCache,
		type WidgetBoardLayout,
		type WidgetBoardLayoutIntent,
		type WidgetBoardLayouts,
		type WidgetBoardLevel,
		type WidgetBoardOpenIntent
	} from '@kneadui/core/widget-board';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import HomeWidget from '../../../demo/HomeWidget.svelte';
	import { crowded, homeDefaults, homeWidgets } from '../../../demo/widget-board-home';

	let { url }: { url: URL } = $props();
	// Read once, as the page renders: every variant is a full page load.
	const query = untrack(() => url.searchParams);
	const asked = query.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const size = (name: string) => {
		const px = Number(query.get(name));
		return px > 0 ? { [name]: { kind: 'max' as const, px } } : {};
	};
	const inset = query.get('inset');
	// What the app read back for the wide form: nothing, something newer, or something unreadable.
	const newer = Object.freeze({ ...homeDefaults.wide, version: 2, order: ['earlier'] });
	const cached = query.get('cached');
	const inCard = query.get('display') === 'inline';
	const noHeight = query.get('height') === 'none';
	const stub = known(asked)
		? createHostStub(asked, {
				capabilities: inCard ? { requestDisplayMode: true } : undefined,
				report: {
					...(inCard
						? { displayMode: 'inline' as const, displayModes: ['inline', 'fullscreen'] as const }
						: {}),
					...(cached
						? {
								viewState: {
									tab: 'home',
									'knead.home': {
										wide: cached === 'newer' ? { layout: newer } : 'not a layout',
										narrow: { layout: 'not one either' }
									}
								}
							}
						: {}),
					...size('width'),
					...(noHeight ? { height: undefined } : size('height')),
					...(inset === null ? {} : { bottomInset: Number(inset) })
				}
			})
		: undefined;
	if (stub) setKneadHost(stub.port);
	const mode = query.get('mode') === 'dark' ? 'dark' : 'light';
	const asksMotion = query.get('motion');
	let motion = $state<'system' | 'reduced' | 'none'>(
		asksMotion === 'reduced' || asksMotion === 'none' ? asksMotion : 'system'
	);
	const home =
		query.get('more') === 'on' ? crowded : { widgets: homeWidgets, defaults: homeDefaults };
	const hasLead = query.get('lead') !== 'off';
	const saved =
		query.get('saved') === 'newer'
			? { wide: newer }
			: query.get('saved') === 'broken'
				? { wide: 'not a layout' }
				: undefined;

	const edits = query.get('edit') === 'on';
	/** `now` keeps a new layout at once, `later` after a moment, `never` refuses it. */
	const saves = query.get('save') ?? 'now';
	let editing = $state(query.get('editing') === 'on');
	let edited = $state.raw<Partial<WidgetBoardLayouts<WidgetBoardLayout>>>({});
	let kept = $state.raw<Partial<WidgetBoardLayouts<unknown>>>({});
	const cache = query.get('cache') === 'on' ? createWidgetBoardCache(useKneadHost()) : undefined;
	let changed = $state<string>();
	const tells = query.get('outcome') === 'on';
	let outcome = $state.raw<Outcome>();
	/** What a failed save puts back. */
	let before: { edited: typeof edited; changed?: string } = { edited: {} };
	const intents: WidgetBoardLayoutIntent[] = [];
	function keep(intent: WidgetBoardLayoutIntent) {
		intents.push(intent);
		before = { edited, changed };
		if (tells) outcome = { status: 'pending' };
		if (saves === 'never') return;
		const apply = () => {
			edited = { ...edited, [intent.layout.formFactor]: intent.layout };
			changed = intent.id;
			void cache?.save(intent);
		};
		if (saves === 'later') setTimeout(apply, 300);
		else apply();
	}

	let ready = $state(false);
	let loading = $state(query.get('loading') === 'on');
	let levels = $state.raw<Record<string, WidgetBoardLevel>>({});
	let note = $state<string>();
	let small = $state(false);
	let selected = $state.raw<WidgetBoardOpenIntent>();
	let open = $state(false);
	let count = $state(0);
	let looked = $state(0);

	// New objects on every data update, as an app that maps its tool result would pass.
	const widgets = $derived(
		home.widgets.map((item) => ({ ...item, level: levels[item.id] ?? item.level }))
	);
	const layouts = $derived(
		small
			? {
					wide: {
						...homeDefaults.wide,
						preferredSizes: { ...homeDefaults.wide.preferredSizes, weather: 'S' as const }
					}
				}
			: { ...saved, ...kept, ...edited }
	);
	const ids = $derived(selected ? (selected.kind === 'widget' ? [selected.id] : selected.ids) : []);

	onMount(() => {
		if (cache) kept = cache.read();
		// Tests drive the host and the app's data from the page.
		Object.assign(window, {
			kneadHostStub: stub,
			kneadBoard: {
				press: (id: string) => {
					levels = { projects: 'quiet', [id]: 'pressing' };
					note = 'Updated now';
				},
				loaded: () => (loading = false),
				shrinkWeather: () => (small = true),
				edit: (on: boolean) => (editing = on),
				move: (to: typeof motion) => (motion = to),
				/** A layout that comes from the app's server, not from an edit here. */
				receive: (layout: WidgetBoardLayout) =>
					(edited = { ...edited, [layout.formFactor]: layout }),
				/** How saving the last edit went, or nothing. */
				outcome: (next?: Outcome) => (outcome = next),
				/** The save failed, so the old layout is back. */
				fail: (reason: string) => {
					({ edited, changed } = before);
					outcome = { status: 'failed', reason };
				},
				intents
			}
		});
		ready = true;
		return () => {
			stub?.close();
			Reflect.deleteProperty(window, 'kneadHostStub');
			Reflect.deleteProperty(window, 'kneadBoard');
		};
	});
</script>

<svelte:head><title>WidgetBoard — Knead UI</title></svelte:head>

<ThemeProvider {mode} {motion} desk>
	<main data-ready={ready} class:card={noHeight} data-same-export={RootWidgetBoard === WidgetBoard}>
		{#snippet title()}
			<div>
				<p class="eyebrow">Synthetic home</p>
				<h1>Saturday, November 14</h1>
				<p class="headline">Nothing here is real.</p>
			</div>
		{/snippet}
		{#snippet header(controls: Snippet)}
			<header class="editable">{@render title()}{@render controls()}</header>
		{/snippet}
		{#if !edits}<header>{@render title()}</header>{/if}
		{#snippet lead({ folded }: { folded: boolean })}
			<section class="needs" aria-label="Needs you">
				<h2>Needs you</h2>
				{#if folded}<p>1 needs you now</p>{:else}
					<p>One fictional thing to look into.</p>
					{#if edits}
						<button type="button" onclick={() => looked++}>Look into it</button>
						<span data-field="looked">{looked}</span>
					{/if}
				{/if}
			</section>
		{/snippet}
		<WidgetBoard
			label="Home widgets"
			{widgets}
			defaults={home.defaults}
			{layouts}
			{loading}
			{changed}
			bottomSpace={20}
			lead={hasLead ? lead : undefined}
			leadLabel="Needs you"
			header={edits ? header : undefined}
			onlayout={edits ? keep : undefined}
			layoutOutcome={outcome && { ...outcome }}
			bind:editing
			onopen={(intent) => {
				selected = intent;
				count++;
				open = true;
			}}
		>
			{#snippet widget(item, size)}<HomeWidget id={item.id} {size} {note} />{/snippet}
		</WidgetBoard>
		<Dialog title="Opened" bind:open size="sm">
			<p>{selected?.kind}, intent <span data-field="count">{count}</span></p>
			<ul>
				{#each ids as id (id)}<li data-opened={id}>{id}</li>{/each}
			</ul>
		</Dialog>
	</main>
</ThemeProvider>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	:global(html),
	:global(body) {
		margin: 0;
	}
	main {
		box-sizing: border-box;
		min-block-size: 100dvh;
		/* The home template's page: 28px above, 48px at the sides, 16px on the phone. */
		padding: 28px min(48px, var(--knead-space-page-x, 96px)) 0;
	}
	.card {
		min-block-size: 0;
	}
	header {
		margin-block-end: 20px;
	}
	.editable {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.needs button {
		min-block-size: 44px;
		font: inherit;
	}
	.eyebrow {
		margin: 0;
		color: var(--knead-text-secondary, inherit);
		font-size: var(--knead-type-eyebrow-size, 15px);
	}
	h1 {
		margin: 0;
		font-size: var(--knead-type-number-l-size, 2.3rem);
		font-weight: var(--knead-type-date-weight, 500);
		line-height: 1.05;
	}
	.headline {
		margin: 0;
		font-size: var(--knead-type-headline-size, 1.6rem);
		line-height: 1.3;
	}
	.needs {
		box-sizing: border-box;
		block-size: 100%;
		padding: var(--knead-space-widget-pad, 1rem);
		border-radius: var(--knead-radius-container, 1rem);
		background: var(--knead-surface-raised, Canvas);
		box-shadow: var(--knead-elevation-raised, none);
	}
	h2 {
		margin: 0;
		font-size: var(--knead-type-section-size, 1.2rem);
	}
</style>
