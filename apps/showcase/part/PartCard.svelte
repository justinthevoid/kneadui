<script lang="ts">
	import { Card, Skeleton, ThemeProvider } from '@kneadui/core';
	import { setKneadHost, type KneadToolResult } from '@kneadui/core/host';
	import type { McpAppsConnection } from '@kneadui/host';
	import { findPart, partNames, partTitles, type PartName } from '../server/parts.ts';
	import ButtonStates from './ButtonStates.svelte';
	import CardStates from './CardStates.svelte';
	import PopoverStates from './PopoverStates.svelte';

	let { connection }: { connection: McpAppsConnection } = $props();

	// The port is the connection's for the frame's life; parts below read it through context.
	// svelte-ignore state_referenced_locally
	const port = setKneadHost(connection.port);

	/** The name in the tool's arguments, once the host has sent them whole. */
	let input: string | undefined = $state();
	/** What the tool answered, when its result carries a part (or `null` for none). */
	let answer: { asked: string | undefined; part: PartName | null } | undefined = $state();
	let cancelled = $state(false);
	/** `false` once it's clear no host answers. */
	let connected: boolean | undefined = $state();

	let root: HTMLElement | undefined = $state();
	let popoverOpen = $state(false);
	let popoverRoot: HTMLElement | null = $state(null);

	/** The answer a tool result carries, or `undefined` when it names no part either way. */
	function answerOf(result: KneadToolResult) {
		const given = result.structuredContent;
		if (!given || !('part' in given)) return undefined;
		const part = typeof given.part === 'string' ? (findPart(given.part) ?? null) : null;
		return { asked: typeof given.asked === 'string' ? given.asked : undefined, part };
	}

	// Inbound tool events; core replays the latest of each to a listener added after it arrived.
	$effect(() => {
		const stops = [
			port.on('toolinput', ({ arguments: args, partial }) => {
				if (partial) return;
				input = typeof args.part === 'string' ? args.part : '';
				cancelled = false;
			}),
			port.on('toolresult', (result) => {
				const found = answerOf(result);
				if (found) answer = found;
				cancelled = false;
			}),
			port.on('toolcancelled', () => {
				cancelled = true;
			})
		];
		return () => stops.forEach((stop) => stop());
	});

	// svelte-ignore state_referenced_locally
	void connection.ready.then((ok) => {
		connected = ok;
	});

	type View =
		| { readonly kind: 'part'; readonly part: PartName }
		| { readonly kind: 'list'; readonly asked: string | undefined }
		| { readonly kind: 'cancelled' }
		| { readonly kind: 'waiting' };

	let view: View = $derived.by(() => {
		if (answer)
			return answer.part
				? { kind: 'part', part: answer.part }
				: { kind: 'list', asked: answer.asked ?? input };
		if (cancelled) return { kind: 'cancelled' };
		if (input !== undefined) {
			const part = findPart(input);
			return part ? { kind: 'part', part } : { kind: 'list', asked: input };
		}
		if (connected === false) return { kind: 'list', asked: undefined };
		return { kind: 'waiting' };
	});

	// The frame's area below the content matches the card: the page takes the provider's colour
	// scheme and the root's background, again whenever the host's theme or colours change.
	$effect(() => {
		void port.theme;
		void port.colors;
		if (!root) return;
		const mode = root.closest('[data-knead-theme]')?.getAttribute('data-mode');
		const page = document.documentElement;
		if (mode === 'light' || mode === 'dark') page.style.colorScheme = mode;
		page.style.backgroundColor = getComputedStyle(root).backgroundColor;
	});

	// The size: the frame never scrolls, so it reports its document's height and the host sizes it
	// to fit. Bits positions a floating popover `fixed`, which adds nothing to the document, so
	// while one is open the root reserves how far it reaches when opened below its trigger.
	const sideOffset = 6;
	const edge = 8;
	// offsetHeight is whole pixels while floating-ui places by the fractional height, and the
	// popover's collision padding leaves no slack: a pixel more keeps it from flipping above.
	const slack = 1;
	let reported = 0;
	let frame = 0;
	let observer: ResizeObserver | undefined;
	let watched: Element | null = null;

	function measure() {
		frame = 0;
		if (!root) return;
		const content =
			popoverOpen && port.can('floatingPanels')
				? document.querySelector<HTMLElement>('[data-knead="portal"] [data-part="content"]')
				: null;
		// The open popover's content resizes the reservation, so it is watched while it is open.
		if (content !== watched) {
			if (watched) observer?.unobserve(watched);
			if (content) observer?.observe(content);
			watched = content;
		}
		const trigger = popoverRoot?.querySelector<HTMLElement>('[data-knead="button"]');
		let reserve = 0;
		if (content && trigger) {
			const top = root.getBoundingClientRect().top;
			const reach =
				trigger.getBoundingClientRect().bottom +
				sideOffset +
				content.offsetHeight +
				edge +
				port.bottomInset +
				slack;
			reserve = Math.ceil(reach - top);
		}
		root.style.minBlockSize = reserve > 0 ? `${reserve}px` : '';
		const height = Math.max(1, Math.ceil(document.documentElement.getBoundingClientRect().height));
		// Until the host is connected nothing is sent, so the first report waits for it.
		if (height === reported || !port.can('reportSize')) return;
		reported = height;
		port.reportSize({ height });
	}

	/** Measures on the next frame, at most once a frame. */
	function schedule() {
		if (!frame) frame = requestAnimationFrame(measure);
	}

	$effect(() => {
		observer = new ResizeObserver(schedule);
		observer.observe(document.documentElement);
		observer.observe(document.body);
		addEventListener('resize', schedule);
		schedule();
		return () => {
			observer?.disconnect();
			observer = undefined;
			watched = null;
			removeEventListener('resize', schedule);
			if (frame) cancelAnimationFrame(frame);
			frame = 0;
		};
	});

	// Opening or closing the popover, a new view, a new inset or the host's offers can all change it.
	$effect(() => {
		void popoverOpen;
		void view;
		void port.bottomInset;
		void port.capabilities;
		schedule();
	});
</script>

<ThemeProvider mode="host" hostColorMode={port.theme}>
	<main
		class="part"
		data-part-root
		bind:this={root}
		style:--host-bottom-inset="{port.bottomInset}px"
	>
		{#if view.kind === 'part'}
			{#if view.part === 'button'}
				<ButtonStates />
			{:else if view.part === 'card'}
				<CardStates />
			{:else}
				<PopoverStates bind:open={popoverOpen} bind:ref={popoverRoot} />
			{/if}
		{:else if view.kind === 'list'}
			<Card title="Knead's parts" meta="Ask for one by name to see it here">
				<p>
					{view.asked === undefined
						? 'Knead can show these parts as a card:'
						: `Knead has no part called "${view.asked}". It has:`}
				</p>
				<ul class="parts">
					{#each partNames as name (name)}
						<li>{partTitles[name]}</li>
					{/each}
				</ul>
			</Card>
		{:else if view.kind === 'cancelled'}
			<Card title="Knead part">
				<p>The call was cancelled, so there's no part to show.</p>
			</Card>
		{:else}
			<Skeleton variant="block" height="10rem" label="Loading the Knead part" />
		{/if}
	</main>
</ThemeProvider>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. The frame never scrolls: the
	   document is as tall as its content, and the host sizes the frame to it. */
	:global(html) {
		block-size: max-content;
	}

	:global(html, body) {
		margin: 0;
		overflow: hidden;
		background: var(--knead-surface-desk, Canvas);
	}

	.part {
		box-sizing: border-box;
		display: grid;
		align-content: start;
		gap: var(--knead-space-3, 0.75rem);
		overflow: hidden;
		padding: var(--knead-space-3, 0.75rem);
		/* The host covers this much at the bottom: content ends above it. */
		padding-block-end: calc(var(--knead-space-3, 0.75rem) + var(--host-bottom-inset, 0px));
		background: var(--knead-surface-desk, Canvas);
		color: var(--knead-text, CanvasText);
	}

	.part p {
		margin: 0;
	}

	.parts {
		margin: var(--knead-space-2, 0.5rem) 0 0;
		padding-inline-start: 1.25rem;
	}
</style>
