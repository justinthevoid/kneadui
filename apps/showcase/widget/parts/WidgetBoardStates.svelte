<script lang="ts">
	import { WidgetBoard, type WidgetBoardLayout } from '@kneadui/core/widget-board';
	import HomeWidget from '../../web/demo/HomeWidget.svelte';
	import { homeDefaults, homeWidgets } from '../../web/demo/widget-board-home';
	import SidebarBoard from './support/SidebarBoard.svelte';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
	let opened = $state<string>();
	// The app's side of an edit: it keeps the layout it is sent.
	let layouts = $state.raw<Partial<Record<'wide' | 'narrow', WidgetBoardLayout>>>({});
	let changed = $state<string>();
</script>

{#snippet board(loading: boolean)}
	<WidgetBoard
		label="Synthetic home"
		widgets={homeWidgets}
		defaults={homeDefaults}
		height={420}
		{loading}
		onopen={(intent) => (opened = intent.kind === 'widget' ? intent.id : intent.ids.join(', '))}
	>
		{#snippet widget(item, size)}<HomeWidget id={item.id} {size} />{/snippet}
	</WidgetBoard>
{/snippet}

{#if preview}
	<SidebarBoard width={320} />
{:else}
	<State name="ChatGPT sidebar" wide>
		<SidebarBoard />
		<span>Drawn at the recorded 1748x1014 sidebar, scaled to this panel.</span>
	</State>
	<State name="short container" wide>
		<SidebarBoard container={{ width: 1088, height: 700 }} />
		<span>Two rows of eight columns: the last two widgets are header strips.</span>
	</State>
	<State name="phone" wide>
		<div class="phone">{@render board(false)}</div>
		<span role="status">{opened ? `Asked to open: ${opened}` : 'Nothing opened yet'}</span>
	</State>
	<State name="edit mode" wide>
		<div class="phone">
			<WidgetBoard
				label="Synthetic home to edit"
				widgets={homeWidgets}
				defaults={homeDefaults}
				{layouts}
				{changed}
				height={420}
				onopen={(intent) => (opened = intent.kind === 'widget' ? intent.id : intent.ids.join(', '))}
				onlayout={({ id, layout }) => {
					layouts = { ...layouts, [layout.formFactor]: layout };
					changed = id;
				}}
			>
				{#snippet widget(item, size)}<HomeWidget id={item.id} {size} />{/snippet}
			</WidgetBoard>
		</div>
		<span
			>Press Edit or hold a widget. Then drag it, resize it with S, M or L, or hide it. On a focused
			widget, Space and the arrow keys do the same as a drag, and a right-click opens its menu. A
			host that keeps no view state offers no Edit.</span
		>
	</State>
	<State name="loading" wide>{@render board(true)}</State>
{/if}

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.phone {
		inline-size: 100%;
		max-inline-size: 358px;
	}
</style>
