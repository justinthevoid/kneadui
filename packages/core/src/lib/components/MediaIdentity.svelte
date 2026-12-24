<script lang="ts">
	import type { Snippet } from 'svelte';
	import MediaArtwork from './MediaArtwork.svelte';

	interface Props {
		title: string;
		subtitle?: string;
		supporting?: string;
		/** Omit artwork in dense collection or queue rows. */
		showArtwork?: boolean;
		artworkSrc?: string | null;
		artworkAlt?: string;
		artworkFallback?: string;
		artworkSize?: 'sm' | 'md' | 'lg';
		/** Set a semantic heading only when appropriate for the consumer's hierarchy. */
		heading?: 2 | 3;
		titleId?: string;
		onopen?: () => void;
		current?: boolean;
		selected?: boolean;
		pending?: boolean;
		currentLabel?: string;
		selectedLabel?: string;
		actions?: Snippet;
		class?: string;
	}
	let {
		title,
		subtitle,
		supporting,
		showArtwork = true,
		artworkSrc = null,
		artworkAlt = '',
		artworkFallback = 'Artwork unavailable',
		artworkSize = 'md',
		heading,
		titleId,
		onopen,
		current = false,
		selected = false,
		pending = false,
		currentLabel = 'Current',
		selectedLabel = 'Selected',
		actions,
		class: className = ''
	}: Props = $props();
</script>

{#snippet titleContent()}
	{#if onopen}
		<button type="button" class="title-action" onclick={onopen}>{title}</button>
	{:else}
		{title}
	{/if}
{/snippet}

<div
	class={['identity', className]}
	data-knead="media-identity"
	data-current={current}
	data-selected={selected}
	data-pending={pending}
>
	{#if showArtwork}
		<MediaArtwork
			src={artworkSrc}
			alt={artworkAlt}
			fallbackLabel={artworkFallback}
			size={artworkSize}
		/>
	{/if}
	<div class="copy">
		{#if heading === 2}
			<h2 id={titleId} dir="auto">{@render titleContent()}</h2>
		{:else if heading === 3}
			<h3 id={titleId} dir="auto">{@render titleContent()}</h3>
		{:else}
			<strong id={titleId} dir="auto">{@render titleContent()}</strong>
		{/if}
		{#if subtitle}<p class="subtitle" dir="auto">{subtitle}</p>{/if}
		{#if supporting}<p class="supporting" dir="auto">{supporting}</p>{/if}
		{#if current || selected || pending}
			<div class="markers">
				{#if current}<span class="marker" data-marker="current">{currentLabel}</span>{/if}
				{#if selected}<span class="marker" data-marker="selected">{selectedLabel}</span>{/if}
				{#if pending}<span class="marker" data-marker="pending">Pending observation</span>{/if}
			</div>
		{/if}
	</div>
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.identity {
			display: flex;
			align-items: center;
			gap: var(--knead-space-3, 0.75rem);
			min-inline-size: 0;
			max-inline-size: 100%;
			color: var(--knead-text, #292825);
			font: inherit;
		}
		.copy {
			min-inline-size: 0;
			flex: 1 1 auto;
			overflow-wrap: anywhere;
		}
		strong,
		h2,
		h3 {
			display: block;
			margin: 0;
			font: inherit;
			font-size: 0.9375rem;
			font-weight: 680;
			line-height: 1.4;
			letter-spacing: -0.015em;
			overflow-wrap: anywhere;
		}
		h2 {
			font-size: 1.2rem;
		}
		h3 {
			font-size: 1.075rem;
		}
		.subtitle,
		.supporting {
			margin: 0.18rem 0 0;
			font-size: 0.85rem;
			line-height: 1.55;
			overflow-wrap: anywhere;
		}
		.subtitle {
			color: var(--knead-text, #292825);
		}
		.supporting {
			font-size: 0.78rem;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
		}
		.title-action {
			color: inherit;
			font: inherit;
			font-weight: inherit;
			font-size: inherit;
			line-height: inherit;
			letter-spacing: inherit;
			text-align: start;
			border: 0;
			background: transparent;
			padding: 0.15rem 0;
			cursor: pointer;
			text-decoration: underline;
			text-decoration-color: transparent;
			text-underline-offset: 0.2em;
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		.title-action:hover {
			text-decoration-color: currentColor;
		}
		.title-action:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 3px;
		}
		.markers {
			display: flex;
			flex-wrap: wrap;
			gap: 0.4rem;
			margin-block-start: 0.4rem;
		}
		.marker {
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: var(--knead-radius-pill, 999px);
			padding: 0.15rem 0.5rem;
			font-size: 0.7rem;
			line-height: 1.4;
			font-weight: 650;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
		}
		[data-marker='current'] {
			border-color: var(--knead-accent, #745845);
			color: var(--knead-text, #292825);
		}
		.actions {
			display: flex;
			gap: 0.5rem;
			flex: 0 1 auto;
			min-inline-size: 0;
			max-inline-size: 100%;
			align-items: center;
		}
		@container (max-width: 370px) {
			.identity {
				align-items: start;
			}
			.actions {
				align-self: center;
			}
		}
		@container (max-width: 290px) {
			.identity {
				flex-wrap: wrap;
			}
			.copy {
				flex: 1 1 100%;
			}
			.actions {
				flex: 1 1 100%;
				flex-wrap: wrap;
				inline-size: 100%;
				max-inline-size: 100%;
				min-inline-size: 0;
				margin-inline-start: 0;
			}
			.actions :global(button) {
				flex: 1 1 100%;
				min-inline-size: 0;
				max-inline-size: 100%;
				inline-size: 100%;
			}
		}
		@media (forced-colors: active) {
			.marker {
				border-color: CanvasText;
				color: CanvasText;
			}
			[data-marker='current'] {
				border-color: Highlight;
			}
		}
	}
</style>
