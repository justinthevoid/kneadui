<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Dialog, Drawer } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import { fitBoard, scrollTile, type BoardFit } from './board.ts';
	import { catalog, partById, type CatalogPart } from './catalog.ts';
	import { statesOf } from './parts/index.ts';

	const port = useKneadHost();
	const uid = $props.id();

	let board: HTMLElement | undefined = $state();
	let heading: HTMLElement | undefined = $state();
	let fit: BoardFit = $state({ mode: 'scroll', columns: 1, rows: catalog.length });
	/** The part open in a panel, if any. */
	let openId: string | undefined = $state();
	let dialogOpen = $state(false);

	// A modal panel where the host allows floating panels; the board's place otherwise.
	let floats = $derived(port.can('floatingPanels'));
	let current = $derived(openId === undefined ? undefined : partById(openId));
	let inPlace = $derived(current !== undefined && !floats);

	// The board fits its tiles to its own size, again on every resize (a ResizeObserver: the size
	// comes from layout, so it can't be derived).
	function observeBoard(element: HTMLElement) {
		board = element;
		const measure = () => {
			const gap = parseFloat(getComputedStyle(element).rowGap) || 0;
			fit = fitBoard({
				width: element.clientWidth,
				height: element.clientHeight,
				count: catalog.length,
				gap,
				frameWidth: document.documentElement.clientWidth
			});
		};
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		measure();
		return () => {
			observer.disconnect();
			if (board === element) board = undefined;
		};
	}

	/** A preview's scale: today's zoom at most, half size at least. */
	const fitScale = { max: 0.8, min: 0.5 };

	/**
	 * Each preview scales down to fit its tile, so none is cut off mid-content; only one that still
	 * doesn't fit at the smallest scale crops, with a fade. The content's height depends on its width,
	 * which depends on the scale, so the fit is iterated. Resizes schedule it for the next frame,
	 * never inside the observer callback, and --fit is written only when it changes, so the observer
	 * settles instead of looping.
	 */
	function fitPreview(outer: HTMLElement) {
		const inner = outer.firstElementChild;
		if (!(inner instanceof HTMLElement)) return;
		let frame = 0;
		let applied = Number(outer.style.getPropertyValue('--fit')) || fitScale.max;
		const clamp = (value: number) =>
			Math.min(fitScale.max, Math.max(fitScale.min, Math.floor(value * 100 + 1e-6) / 100));
		const measure = (scale: number) => {
			outer.style.setProperty('--fit', String(scale));
			return inner.offsetHeight;
		};
		const fit = () => {
			frame = 0;
			const room = outer.clientHeight;
			if (room <= 0) return;
			let scale = applied;
			for (let i = 0; i < 4; i++) {
				const next = clamp(room / Math.max(1, measure(scale)));
				if (next === scale) break;
				scale = next;
			}
			// The last step can land a hair over; step down until the scaled content fits.
			while (scale > fitScale.min && measure(scale) * scale > room + 0.5)
				scale = clamp(scale - 0.01);
			const cropped = measure(scale) * scale > room + 0.5;
			applied = scale;
			// Measuring left --fit at the last scale it tried; leave it at the one that fits.
			if (outer.style.getPropertyValue('--fit') !== String(applied))
				outer.style.setProperty('--fit', String(applied));
			outer.dataset.fit = applied.toFixed(2);
			outer.toggleAttribute('data-cropped', cropped);
		};
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(fit);
		};
		const observer = new ResizeObserver(schedule);
		observer.observe(outer);
		observer.observe(inner);
		schedule();
		return () => {
			observer.disconnect();
			if (frame) cancelAnimationFrame(frame);
		};
	}

	async function open(part: CatalogPart) {
		openId = part.id;
		if (floats) {
			dialogOpen = true;
			return;
		}
		await tick();
		heading?.focus();
	}

	/** Back to the board, with focus on the tile that opened the panel. */
	async function close() {
		const id = openId;
		openId = undefined;
		dialogOpen = false;
		if (id === undefined) return;
		await tick();
		board?.querySelector<HTMLElement>(`[data-part="${id}"] button`)?.focus();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape' || event.defaultPrevented) return;
		// An open popover or menu inside the panel takes this Escape for itself.
		const region = event.currentTarget as HTMLElement;
		if (
			region.querySelector(':is([data-knead="popover"], [data-knead="menu"]) [data-part="content"]')
		)
			return;
		event.preventDefault();
		void close();
	}

	let grid = $derived(
		fit.mode === 'scroll'
			? `grid-template-columns: repeat(${fit.columns}, minmax(0, 1fr)); grid-auto-rows: ${scrollTile.height}px;`
			: `grid-template-columns: repeat(${fit.columns}, minmax(0, 1fr)); grid-template-rows: repeat(${fit.rows}, minmax(0, 1fr));`
	);
</script>

{#snippet states(part: CatalogPart)}
	{@const States = statesOf[part.id]}
	<div class="states" data-states={part.id}><States /></div>
{/snippet}

<div class="gallery">
	{#if inPlace && current}
		<!-- Escape anywhere in the panel goes back, as it would close a modal. -->
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<section class="expanded" aria-labelledby="{uid}-panel" {onkeydown}>
			<header>
				<div class="heading">
					<h2 id="{uid}-panel" tabindex="-1" bind:this={heading}>{current.name}</h2>
					<p class="summary">{current.summary}</p>
				</div>
				<Button onclick={close}>Back to all parts</Button>
			</header>
			<div class="body">{@render states(current)}</div>
		</section>
	{:else}
		<ul class="board" data-mode={fit.mode} style={grid} {@attach observeBoard} aria-label="Parts">
			{#each catalog as part (part.id)}
				{@const Preview = statesOf[part.id]}
				<li class="tile" data-part={part.id}>
					<div class="top">
						<button
							type="button"
							class="open"
							aria-describedby="{uid}-{part.id}-summary"
							onclick={() => open(part)}>{part.name}</button
						>
						<span class="count">{part.states.length} states</span>
					</div>
					<p class="summary" id="{uid}-{part.id}-summary">{part.summary}</p>
					{#if fit.mode !== 'compact'}
						<div class="preview" inert aria-hidden="true" {@attach fitPreview}>
							<div class="fit"><Preview preview /></div>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

{#if floats}
	{#if fit.mode === 'scroll'}
		<Drawer
			bind:open={dialogOpen}
			title={current?.name ?? 'Part'}
			description={current?.summary}
			size="lg"
			class="gallery-panel"
			onclose={close}
		>
			{#if current}{@render states(current)}{/if}
		</Drawer>
	{:else}
		<Dialog
			bind:open={dialogOpen}
			title={current?.name ?? 'Part'}
			description={current?.summary}
			size="lg"
			class="gallery-panel"
			onclose={close}
		>
			{#if current}{@render states(current)}{/if}
		</Dialog>
	{/if}
{/if}

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. The look is provisional
: existing tokens only. */
	.gallery {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-block-size: 0;
	}

	.board {
		display: grid;
		flex: 1;
		gap: var(--knead-space-3, 0.75rem);
		min-block-size: 0;
		margin: 0;
		padding: 0;
		overflow: hidden;
		list-style: none;
	}

	.board[data-mode='scroll'] {
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	.tile {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--knead-space-1, 0.25rem);
		min-block-size: 0;
		min-inline-size: 0;
		padding: var(--knead-space-3, 0.75rem);
		overflow: hidden;
		isolation: isolate;
		border: 1px solid var(--knead-border, GrayText);
		border-radius: var(--knead-radius-container, 1rem);
		/* Tiles rest on the desk: the resting surface, its sheen, its rim and shadow, and its grain. */
		background-color: var(--knead-surface-resting, Canvas);
		background-image: var(--knead-sheen-resting, none);
		box-shadow: var(--knead-elevation-resting, var(--knead-shadow-resting, none));
	}

	.tile::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background-image: var(--knead-grain-tile, none);
		background-size: 220px;
		opacity: var(--knead-grain-resting, 0);
		mix-blend-mode: var(--knead-grain-blend, normal);
		animation: none !important;
		pointer-events: none;
	}

	.board[data-mode='compact'] .tile {
		justify-content: center;
		/* Room for a name and count that wrap onto two lines in a 48px tile. */
		padding-block: var(--knead-space-1, 0.25rem);
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0 var(--knead-space-2, 0.5rem);
	}

	.open {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 650;
		text-align: start;
		cursor: pointer;
	}

	/* The button stretches over the whole tile, so the tile is one target. */
	.open::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: inherit;
	}

	.open:focus-visible {
		outline: none;
	}

	.open:focus-visible::after {
		outline: 3px solid var(--knead-focus, Highlight);
		outline-offset: -3px;
	}

	.tile:hover {
		border-color: var(--knead-text-secondary, GrayText);
	}

	.count,
	.summary {
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
		font-size: 0.8125rem;
	}

	.board[data-mode='compact'] .summary {
		display: none;
	}

	/* The preview's room in the tile; its content scales to fit it (see fitPreview). */
	.preview {
		--fit: 0.8;
		flex: 1;
		min-block-size: 0;
		margin-block-start: var(--knead-space-1, 0.25rem);
		overflow: hidden;
	}

	/* Only a preview that still doesn't fit at half size crops, and it fades out rather than cuts. */
	.preview:global([data-cropped]) {
		mask-image: linear-gradient(to bottom, #000 calc(100% - 1.5rem), transparent);
	}

	.fit {
		display: flex;
		flex-wrap: wrap;
		align-content: flex-start;
		align-items: flex-start;
		gap: var(--knead-space-2, 0.5rem);
		inline-size: calc(100% / var(--fit));
		transform: scale(var(--fit));
		transform-origin: top left;
	}

	.fit > :global(*) {
		max-inline-size: 100%;
	}

	.expanded {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--knead-space-3, 0.75rem);
		min-block-size: 0;
	}

	.expanded header {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--knead-space-2, 0.5rem) var(--knead-space-3, 0.75rem);
	}

	.heading {
		display: grid;
		gap: var(--knead-space-1, 0.25rem);
	}

	h2 {
		margin: 0;
		font-size: 1.125rem;
	}

	h2:focus {
		outline: none;
	}

	h2:focus-visible {
		outline: 3px solid var(--knead-focus, Highlight);
		outline-offset: 2px;
	}

	.body {
		flex: 1;
		min-block-size: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	.states {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		align-items: start;
		gap: var(--knead-space-3, 0.75rem);
	}

	.states > :global(.note) {
		grid-column: 1 / -1;
	}

	/* Every modal in the showcase (this panel, and the dialogs and sheets its parts open) keeps clear
	   of what the host covers at the bottom: the top layer is laid out against the viewport, so the
	   root's padding doesn't reach it. */
	:global([data-showcase-root] dialog) {
		inset-block-end: var(--host-bottom-inset, 0px);
	}

	:global(.gallery-panel[data-dialog-content]) .states {
		max-block-size: calc(100dvh - var(--host-bottom-inset, 0px) - 10rem);
		overflow-y: auto;
	}
</style>
