<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface ScrollAreaProps {
		/** Accessible name for the focusable viewport. */
		label: string;
		orientation?: 'vertical' | 'horizontal' | 'both';
		/** CSS length; otherwise constrain the root with the enclosing layout. */
		maxHeight?: string;
		dir?: 'ltr' | 'rtl';
		/**
		 * Turn off only when what scrolls is itself reached and moved by keyboard, such as a row of
		 * buttons with arrow keys, so the region isn't a second Tab stop. Default true.
		 */
		tabStop?: boolean;
		children: Snippet;
		class?: string;
		/** Bindable root and native scrolling element. */
		ref?: HTMLDivElement | null;
		viewportRef?: HTMLDivElement | null;
	}
</script>

<script lang="ts">
	import { ScrollArea as Bits } from 'bits-ui';
	let {
		label,
		orientation = 'vertical',
		maxHeight,
		dir = 'ltr',
		tabStop = true,
		children,
		class: className = '',
		ref = $bindable(null),
		viewportRef = $bindable(null)
	}: ScrollAreaProps = $props();

	// Bits UI 2.21's vertical drag mistakenly uses the horizontal RTL sign. Keep its
	// native viewport, measurement, thumb and LTR behavior; correct only RTL vertical drag.
	let rtlDrag: { pointerId: number; offset: number } | null = null;

	function moveRtlVertical(event: PointerEvent) {
		const drag = rtlDrag;
		if (!drag || event.pointerId !== drag.pointerId || !viewportRef) return;
		const track = event.currentTarget as HTMLElement;
		const thumb = track.querySelector<HTMLElement>('[data-scroll-area-thumb]');
		if (!thumb) return;
		const style = getComputedStyle(track);
		const start = parseFloat(style.paddingTop) || 0;
		const end = parseFloat(style.paddingBottom) || 0;
		const travel = track.clientHeight - start - end - thumb.getBoundingClientRect().height;
		const range = viewportRef.scrollHeight - viewportRef.clientHeight;
		if (travel <= 0 || range <= 0) return;
		const position =
			event.clientY - track.getBoundingClientRect().top - track.clientTop - start - drag.offset;
		viewportRef.scrollTop = Math.max(0, Math.min(1, position / travel)) * range;
	}

	function startRtlVertical(event: PointerEvent) {
		if (dir !== 'rtl' || event.button !== 0 || !event.isPrimary || !viewportRef) return;
		const track = event.currentTarget as HTMLElement;
		const thumb = track.querySelector<HTMLElement>('[data-scroll-area-thumb]');
		if (!thumb) return;
		const rect = thumb.getBoundingClientRect();
		rtlDrag = {
			pointerId: event.pointerId,
			offset: thumb.contains(event.target as Node) ? event.clientY - rect.top : rect.height / 2
		};
		event.preventDefault();
		event.stopImmediatePropagation();
		track.setPointerCapture(event.pointerId);
		moveRtlVertical(event);
	}

	function dragRtlVertical(event: PointerEvent) {
		if (rtlDrag?.pointerId !== event.pointerId) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		if (dir === 'rtl') moveRtlVertical(event);
		else endRtlVertical(event);
	}

	function endRtlVertical(event: PointerEvent) {
		if (rtlDrag?.pointerId !== event.pointerId) return;
		rtlDrag = null;
		event.stopImmediatePropagation();
		const track = event.currentTarget as HTMLElement;
		if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId);
	}

	// The Bits document wheel listener applies the offset, but does not prevent the
	// outer default scroll when one step reaches or crosses the end. Capture only
	// this root's own track events while the viewport can still move.
	$effect(() => {
		const root = ref;
		if (!root) return;
		function containTrackWheel(event: WheelEvent) {
			const viewport = viewportRef;
			if (!viewport || event.ctrlKey || !(event.target instanceof Element)) return;
			const track = event.target.closest('[data-scroll-area-scrollbar]');
			if (track?.parentElement !== root) return;
			const vertical = track.getAttribute('data-orientation') === 'vertical';
			const delta = vertical ? event.deltaY : event.deltaX;
			const range = vertical
				? viewport.scrollHeight - viewport.clientHeight
				: viewport.scrollWidth - viewport.clientWidth;
			const offset = vertical ? viewport.scrollTop : viewport.scrollLeft;
			const negative = !vertical && dir === 'rtl';
			const min = negative ? -range : 0;
			const max = negative ? 0 : range;
			if ((delta < 0 && offset > min) || (delta > 0 && offset < max)) event.preventDefault();
		}
		root.addEventListener('wheel', containTrackWheel, { capture: true, passive: false });
		return () => root.removeEventListener('wheel', containTrackWheel, true);
	});
</script>

<Bits.Root
	bind:ref
	type="auto"
	{dir}
	class={['knead-scroll-area', className]}
	data-knead="scroll-area"
	data-axis={orientation}
	style={maxHeight ? 'max-block-size:' + maxHeight : undefined}
>
	<Bits.Viewport
		bind:ref={viewportRef}
		class="viewport"
		data-part="scroll-viewport"
		role="region"
		aria-label={label}
		tabindex={tabStop ? 0 : -1}
	>
		{@render children()}
	</Bits.Viewport>
	{#if orientation !== 'horizontal'}
		<Bits.Scrollbar
			orientation="vertical"
			class="track vertical"
			aria-hidden="true"
			onpointerdowncapture={startRtlVertical}
			onpointermovecapture={dragRtlVertical}
			onpointerupcapture={endRtlVertical}
			onpointercancelcapture={endRtlVertical}
			onlostpointercapture={endRtlVertical}
		>
			<Bits.Thumb class="thumb" />
		</Bits.Scrollbar>
	{/if}
	{#if orientation !== 'vertical'}
		<Bits.Scrollbar orientation="horizontal" class="track horizontal" aria-hidden="true">
			<Bits.Thumb class="thumb" />
		</Bits.Scrollbar>
	{/if}
	{#if orientation === 'both'}<Bits.Corner class="corner" />{/if}
</Bits.Root>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		:global([data-knead='scroll-area']) {
			display: flex;
			flex-direction: column;
			min-inline-size: 0;
			min-block-size: 0;
			max-inline-size: 100%;
			overflow: hidden;
		}
		:global([data-knead='scroll-area'] > .viewport) {
			box-sizing: border-box;
			flex: 1 1 auto;
			min-inline-size: 0;
			min-block-size: 0;
			scroll-behavior: auto;
			isolation: isolate;
			border-radius: var(--knead-radius-inner, 8px);
		}
		:global([data-knead='scroll-area'] > .viewport:focus-visible) {
			outline: 2px solid var(--knead-focus, Highlight);
			outline-offset: -2px;
		}
		/* Overlay tracks do not manufacture overflow. Keep sticky descendants below them. */
		:global([data-knead='scroll-area'] > .track) {
			display: flex;
			box-sizing: border-box;
			touch-action: none;
			z-index: 1;
			-webkit-user-select: none;
			user-select: none;
			padding: 2px;
			background: var(--knead-surface-muted, Canvas);
			border-radius: var(--knead-radius-full, 9999px);
		}
		:global([data-knead='scroll-area'] > .vertical) {
			inline-size: var(--knead-space-3, 0.75rem);
		}
		:global([data-knead='scroll-area'] > .horizontal) {
			flex-direction: column;
			block-size: var(--knead-space-3, 0.75rem);
		}
		:global([data-knead='scroll-area'] > .track > .thumb) {
			flex: 1;
			border-radius: var(--knead-radius-full, 9999px);
			background: var(--knead-text-secondary, GrayText);
		}
		:global([data-knead='scroll-area'] > .corner) {
			z-index: 1;
			background: var(--knead-surface-muted, Canvas);
		}
		@media (forced-colors: active) {
			:global([data-knead='scroll-area'] > .track) {
				background: Canvas;
				border: 1px solid CanvasText;
			}
			:global([data-knead='scroll-area'] > .track > .thumb) {
				background: CanvasText;
				forced-color-adjust: none;
			}
			:global([data-knead='scroll-area'] > .viewport:focus-visible) {
				outline-color: Highlight;
			}
		}
	}
</style>
