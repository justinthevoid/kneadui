<script lang="ts">
	// The board as a host's container gives it, scaled down as a picture. Not a live host. The default
	// is ChatGPT's recorded 1748x1014 sidebar, 112px covered at the bottom, under a
	// 140px page header with 48px margins and 20px kept below.
	import { untrack } from 'svelte';
	import { createKneadHost, setKneadHost } from '@kneadui/core/host';
	import { WidgetBoard } from '@kneadui/core/widget-board';
	import HomeWidget from '../../../web/demo/HomeWidget.svelte';
	import { homeDefaults, homeWidgets } from '../../../web/demo/widget-board-home';

	let {
		width,
		container = { width: 1748, height: 1014 }
	}: {
		/** Set for a fixed width; otherwise the picture is as wide as its place. */
		width?: number;
		container?: { width: number; height: number };
	} = $props();

	const host = untrack(() => container);
	const drawn = { width: host.width - 2 * 48, height: host.height - 140 - 112 - 20 };
	const sidebar = createKneadHost({
		report: () => ({
			width: { kind: 'max', px: host.width },
			height: { kind: 'max', px: host.height },
			bottomInset: 112
		}),
		capabilities: () => ({})
	});
	setKneadHost(sidebar.port);
	$effect(() => () => sidebar.close());

	let measured = $state(untrack(() => width ?? 0));
	const scale = $derived((width ?? measured) / drawn.width);
</script>

<div
	class="picture"
	role="img"
	aria-label="A synthetic home board of five widgets"
	style:inline-size={width ? `${width}px` : undefined}
	style:block-size={`${drawn.height * scale}px`}
	bind:clientWidth={measured}
>
	<div
		inert
		class="drawn"
		style:inline-size={`${drawn.width}px`}
		style:transform={`scale(${scale})`}
	>
		<WidgetBoard
			label="Synthetic home"
			widgets={homeWidgets}
			defaults={homeDefaults}
			height={drawn.height}
			onopen={() => {}}
		>
			{#snippet lead()}<div class="lead">Needs you</div>{/snippet}
			{#snippet widget(item, size)}<HomeWidget id={item.id} {size} />{/snippet}
		</WidgetBoard>
	</div>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.picture {
		position: relative;
		inline-size: 100%;
		overflow: hidden;
	}
	.drawn {
		position: absolute;
		inset-block-start: 0;
		inset-inline-start: 0;
		transform-origin: 0 0;
	}
	.lead {
		box-sizing: border-box;
		block-size: 100%;
		padding: 28px;
		border-radius: var(--knead-radius-container, 1rem);
		background: var(--knead-surface-raised, Canvas);
		box-shadow: var(--knead-elevation-raised, none);
		font-weight: 650;
	}
</style>
