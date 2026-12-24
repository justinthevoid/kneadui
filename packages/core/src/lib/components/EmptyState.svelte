<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface EmptyStateProps {
		title: string;
		description: string;
		kind?: 'empty' | 'unavailable' | 'permission' | 'error';
		/** Optional app-owned recovery/navigation controls; no retry is inferred. */
		actions?: Snippet;
		icon?: Snippet;
		class?: string;
	}
</script>

<script lang="ts">
	let {
		title,
		description,
		kind = 'empty',
		actions,
		icon,
		class: className = ''
	}: EmptyStateProps = $props();
	const id = $props.id();
</script>

<section
	class={['empty-state', className]}
	data-knead="empty-state"
	data-kind={kind}
	aria-labelledby={id + '-title'}
	aria-describedby={id + '-description'}
>
	<div class="symbol" aria-hidden="true">
		{#if icon}{@render icon()}
		{:else}<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
				<rect x="6" y="8" width="20" height="16" rx="4" stroke="currentColor" stroke-width="1.6" />
				<path d="M11 16h10" stroke="currentColor" stroke-linecap="round" stroke-width="1.6" />
			</svg>{/if}
	</div>
	<div class="content">
		<h3 id={id + '-title'} dir="auto">{title}</h3>
		<p id={id + '-description'} dir="auto">{description}</p>
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	</div>
</section>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.empty-state {
			display: flex;
			align-items: flex-start;
			gap: var(--knead-space-3, 0.75rem);
			padding: var(--knead-space-4, 1rem);
			min-inline-size: 0;
			border: 1px dashed var(--knead-border, #d9d4cb);
			border-radius: var(--knead-radius-md, 0.85rem);
			background: var(--knead-surface-muted, #eeebe4);
			color: var(--knead-text, #292825);
			font-family: var(--knead-font-body, inherit);
		}
		.symbol {
			display: grid;
			place-items: center;
			inline-size: 2.5rem;
			block-size: 2.5rem;
			flex: none;
			border-radius: var(--knead-radius-inner, 8px);
			background: var(--knead-surface, #faf8f3);
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
		}
		.symbol svg {
			inline-size: 1.7rem;
			block-size: 1.7rem;
		}
		.content {
			min-inline-size: 0;
			flex: 1;
		}
		h3 {
			margin: 0;
			font: inherit;
			font-size: var(--knead-type-body-size, 1rem);
			font-weight: var(--knead-type-title-weight, 600);
			line-height: 1.45;
			overflow-wrap: anywhere;
		}
		p {
			margin: var(--knead-space-1, 0.25rem) 0 0;
			font-size: var(--knead-type-meta-size, 0.875rem);
			line-height: var(--knead-type-body-leading, 1.45);
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			overflow-wrap: anywhere;
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: var(--knead-space-2, 0.5rem);
			margin-block-start: var(--knead-space-3, 0.75rem);
		}
		[data-kind='error'] {
			border-style: solid;
			border-inline-start: 3px solid var(--knead-tone-danger-edge, var(--knead-danger, #913d32));
		}
		@container (max-width: 280px) {
			.empty-state {
				flex-direction: column;
			}
		}
		@container (max-width: 320px) {
			.actions {
				min-inline-size: 0;
			}
			.actions :global(button) {
				min-inline-size: 0;
				max-inline-size: 100%;
				flex: 1 1 100%;
			}
		}
		@media (forced-colors: active) {
			.empty-state {
				border: 1px solid CanvasText;
				background: Canvas;
			}
			.symbol {
				border: 1px solid CanvasText;
			}
			p {
				color: CanvasText;
			}
		}
	}
</style>
