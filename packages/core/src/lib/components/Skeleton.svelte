<script module lang="ts">
	export interface SkeletonProps {
		variant?: 'line' | 'block' | 'circle';
		lines?: number;
		width?: string;
		height?: string;
		/** Announces loading once. Omit when an ancestor owns loading status. */
		label?: string;
		class?: string;
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { allowedFor, useMotion } from '../motion/motion.svelte.js';

	let {
		variant = 'line',
		lines = 1,
		width,
		height,
		label,
		class: className
	}: SkeletonProps = $props();
	let rows = $derived(
		variant === 'line' && Number.isFinite(lines) ? Math.max(1, Math.floor(lines)) : 1
	);
	let root: HTMLSpanElement;
	let visual: HTMLSpanElement;
	const motion = useMotion();

	// One finite entrance, never a looping shimmer or a success signal.
	onMount(() => {
		// Older Skeleton consumers also used a bare data-motion ancestor as an opt-out.
		// Keep that local compatibility behavior without broadening the shared motion ceiling.
		const element = root;
		const tree = element.getRootNode();
		const legacyRestricted = () =>
			!!element.closest('[data-motion="reduced"], [data-motion="none"]');
		if (!allowedFor(motion, element) || legacyRestricted()) return;
		const duration = motion.values(element).slow;
		// Animate only the decorative content; caller opacity on the public root always applies.
		const run = motion.play(visual, [{ opacity: 0.68 }, { opacity: 1 }], { duration });
		if (!run) return;
		const document = element.ownerDocument;
		const view = document.defaultView;
		if (!view) return () => run.stop();
		const observer = new view.MutationObserver(() => {
			if (!element.isConnected || element.getRootNode() !== tree || legacyRestricted()) {
				run.stop();
				observer.disconnect();
				view.clearTimeout(expiry);
			}
		});
		// Observe the actual DOM tree, including a separately mounted ShadowRoot.
		// A cross-tree move ends this finite entrance rather than restarting it.
		const options: MutationObserverInit = {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ['data-motion']
		};
		observer.observe(tree, options);
		if (tree !== document) observer.observe(document, options);
		// This timer only releases the compatibility observer for the finite entrance.
		const expiry = view.setTimeout(() => observer.disconnect(), duration + 100);
		return () => {
			view.clearTimeout(expiry);
			observer.disconnect();
			run.stop();
		};
	});
</script>

<span
	bind:this={root}
	class={['knead-skeleton', className]}
	data-knead="skeleton"
	data-variant={variant}
	role={label ? 'status' : undefined}
	aria-hidden={label ? undefined : 'true'}
	style:inline-size={variant === 'line' ? width : undefined}
>
	{#if label}<span class="visually-hidden">{label}</span>{/if}
	<span class="visual" bind:this={visual} aria-hidden="true">
		{#each { length: rows }, index (index)}
			<span
				class="bone"
				data-part="skeleton-bone"
				aria-hidden="true"
				data-last={rows > 1 && index === rows - 1}
				style:inline-size={variant === 'line' ? undefined : width}
				style:block-size={variant === 'line' ? undefined : height}
			></span>
		{/each}
	</span>
</span>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.knead-skeleton {
			display: grid;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			max-inline-size: 100%;
		}
		.knead-skeleton[data-variant='circle'] {
			display: inline-grid;
		}
		.visual {
			display: grid;
			gap: inherit;
			min-inline-size: 0;
			max-inline-size: 100%;
		}
		.visually-hidden {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.bone {
			display: block;
			block-size: 0.8em;
			border-radius: var(--knead-radius-inner, 8px);
			background-color: var(--knead-surface-muted, #e9e4dc);
		}
		.bone[data-last='true'] {
			inline-size: 60%;
		}
		[data-variant='block'] .bone {
			inline-size: 100%;
			block-size: 6rem;
			border-radius: var(--knead-radius-container, 1rem);
		}
		[data-variant='circle'] .bone {
			inline-size: 2.5rem;
			block-size: 2.5rem;
			aspect-ratio: 1;
			border-radius: 50%;
		}
		@media (forced-colors: active) {
			.bone {
				box-sizing: border-box;
				background: Canvas;
				border: 1px dashed CanvasText;
			}
		}
	}
</style>
