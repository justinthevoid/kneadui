<script lang="ts">
	import type { Snippet } from 'svelte';
	let {
		title,
		description,
		tone = 'neutral',
		actions
	}: {
		title: string;
		description: string;
		tone?: 'neutral' | 'warning' | 'error';
		actions?: Snippet;
	} = $props();
	const uid = $props.id();
</script>

<aside data-knead="action-notice" data-tone={tone} aria-labelledby={uid}>
	<div>
		<strong id={uid} dir="auto">{title}</strong>
		<p dir="auto">{description}</p>
	</div>
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
</aside>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		aside {
			display: flex;
			align-items: center;
			justify-content: space-between;
			flex-wrap: wrap;
			gap: 1rem;
			padding: 1rem 1.1rem;
			border-inline-start: 3px solid var(--knead-border, #d9d4cb);
			background: var(--knead-surface-muted, #eeebe4);
			border-radius: var(--knead-radius-element, 0.5rem);
			color: var(--knead-text, #292825);
			font-family: var(--knead-font-body, inherit);
			overflow-wrap: anywhere;
		}
		aside > div:first-child {
			flex: 1 1 15rem;
			min-inline-size: 0;
		}
		strong {
			font-size: 0.875rem;
			line-height: 1.5;
		}
		p {
			font-size: 0.8rem;
			line-height: 1.7;
			margin: 0.3rem 0 0;
			color: var(--knead-text-secondary, #6f6a61);
		}
		.actions {
			min-inline-size: 0;
			max-inline-size: 100%;
			display: flex;
			align-items: center;
			flex-wrap: wrap;
			gap: 0.6rem;
		}
		[data-tone='warning'] {
			border-inline-start-color: var(--knead-tone-warning-edge, var(--knead-accent, #745845));
		}
		[data-tone='error'] {
			border-inline-start-color: var(
				--knead-tone-danger-edge,
				var(--knead-tone-danger-text, #913d32)
			);
		}
	}
</style>
