<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { useMotion, type MotionRun } from '../motion/motion.svelte.js';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Icon from './Icon.svelte';

	interface Props {
		label: string;
		open?: boolean;
		children: Snippet;
		summary?: Snippet;
		class?: string;
	}
	let {
		label,
		open = $bindable(false),
		children,
		summary,
		class: className = ''
	}: Props = $props();
	// The motion module skips the entrance while restricted and completes it when policy tightens.
	const motion = useMotion();
	let details = $state<HTMLDetailsElement>();
	let trigger = $state<HTMLElement>();
	let content = $state<HTMLDivElement>();
	let mounted = $state(false);
	let wasOpen = false;
	let entrance: MotionRun | undefined;

	// Freeze only the initial HTML attribute. Hydration must not overwrite native toggles.
	const initiallyOpen = untrack(() => open);

	function cancelEntrance() {
		const active = entrance;
		entrance = undefined;
		active?.stop();
	}

	function reveal() {
		if (!content) return;
		// Only a new opening starts this animation. CSS owns the visible resting state, and the
		// timing comes from the content's computed animation-duration and timing function.
		entrance = motion.play(content, [
			{ opacity: 0, transform: 'translateY(-0.25rem)' },
			{ opacity: 1, transform: 'none' }
		]);
	}

	function toggle(event: Event) {
		const nextOpen = (event.currentTarget as HTMLDetailsElement).open;
		const opening = nextOpen && !wasOpen;
		wasOpen = nextOpen;
		if (open !== nextOpen) open = nextOpen;
		cancelEntrance();
		if (mounted && opening) reveal();
	}

	$effect.pre(() => {
		if (!mounted || !details) return;
		if (!open) {
			cancelEntrance();
			// A controlled close can restore focus before the browser hides the content.
			if (content && trigger && content.contains(content.ownerDocument.activeElement)) {
				trigger.focus({ preventScroll: true });
			}
		}
		if (details.open !== open) details.open = open;
	});

	onMount(() => {
		// Preserve SSR/native openness without replaying an entrance during hydration.
		wasOpen = details?.open ?? open;
		if (details && details.open !== initiallyOpen) open = details.open;
		mounted = true;
		return () => {
			mounted = false;
			cancelEntrance();
		};
	});
</script>

{#snippet contents()}
	<summary bind:this={trigger}>
		<span class="summary-content">
			{#if summary}{@render summary()}{:else}{label}{/if}
		</span>
		<span class="chevron"><Icon icon={ChevronDown} size={18} /></span>
	</summary>
	<div class="content" bind:this={content}>{@render children()}</div>
{/snippet}

{#if initiallyOpen}
	<details
		open
		class={['knead-disclosure', className]}
		bind:this={details}
		data-knead="disclosure"
		data-open={open}
		ontoggle={toggle}
	>
		{@render contents()}
	</details>
{:else}
	<details
		class={['knead-disclosure', className]}
		bind:this={details}
		data-knead="disclosure"
		data-open={open}
		ontoggle={toggle}
	>
		{@render contents()}
	</details>
{/if}

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-disclosure {
			min-inline-size: 0;
			border-block-start: 1px solid var(--knead-border, #d9d4cb);
		}
		summary {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: var(--knead-space-4, 1rem);
			min-block-size: var(--knead-control-size, 2.75rem);
			padding-block: var(--knead-space-3, 0.75rem);
			border-radius: var(--knead-radius-sm, 0.5rem);
			list-style: none;
			font-size: var(--knead-type-meta-size, 0.85rem);
			font-weight: var(--knead-type-label-weight, 650);
			cursor: pointer;
			touch-action: manipulation;
		}
		summary::-webkit-details-marker {
			display: none;
		}
		summary:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 3px;
		}
		.summary-content {
			display: flex;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
		}
		.chevron {
			display: flex;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			transition: transform var(--knead-duration-normal, 200ms) var(--knead-ease, ease);
		}
		details[open] .chevron {
			transform: rotate(180deg);
		}
		.content {
			min-inline-size: 0;
			/* Resolve public timing tokens through CSS without assigning an animation name. */
			animation-duration: var(--knead-duration-normal, 200ms);
			animation-timing-function: var(--knead-ease, ease);
		}
		@media (prefers-reduced-motion: reduce) {
			.chevron {
				transition: none;
			}
		}
	}
</style>
