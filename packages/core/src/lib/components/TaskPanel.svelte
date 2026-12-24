<script lang="ts">
	import type { Snippet } from 'svelte';
	let {
		title,
		description,
		eyebrow,
		status,
		actions,
		children
	}: {
		title: string;
		description?: string;
		eyebrow?: string;
		status?: Snippet;
		actions?: Snippet;
		children: Snippet;
	} = $props();
	const uid = $props.id();
</script>

<section aria-labelledby={`${uid}-title`} data-knead="task-panel">
	<header>
		<div>
			{#if eyebrow}<p class="eyebrow">{eyebrow}</p>{/if}
			<h2 id={`${uid}-title`}>{title}</h2>
			{#if description}<p class="description">{description}</p>{/if}
		</div>
		{#if status}<div class="status">{@render status()}</div>{/if}
	</header>
	<div class="body">{@render children()}</div>
	{#if actions}<footer>{@render actions()}</footer>{/if}
</section>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		section {
			min-inline-size: 0;
			padding: clamp(1rem, 3cqi, 2rem);
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: var(--knead-radius-lg, 1.25rem);
			background: var(--knead-surface, #faf8f3);
			color: var(--knead-text, #292825);
			font-family: var(--knead-font-body, inherit);
		}
		header {
			display: flex;
			align-items: flex-start;
			justify-content: space-between;
			gap: 1rem;
			flex-wrap: wrap;
		}
		header > div:first-child {
			flex: 1 1 15rem;
			min-inline-size: 0;
		}
		h2 {
			font: inherit;
			font-weight: 650;
			font-size: clamp(1.2rem, 3cqi, 1.6rem);
			line-height: 1.2;
			letter-spacing: -0.025em;
			margin: 0;
			overflow-wrap: anywhere;
		}
		.eyebrow {
			font-size: 0.7rem;
			letter-spacing: 0.08em;
			font-weight: 650;
			text-transform: uppercase;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			margin: 0 0 0.65rem;
		}
		.description {
			font-size: 0.875rem;
			line-height: 1.65;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			margin: 0.6rem 0 0;
			max-inline-size: 65ch;
			overflow-wrap: anywhere;
		}
		.body {
			margin-block-start: 1.4rem;
			min-inline-size: 0;
		}
		footer {
			display: flex;
			align-items: center;
			flex-wrap: wrap;
			gap: 0.75rem;
			border-block-start: 1px solid var(--knead-border, #d9d4cb);
			margin-block-start: 1.25rem;
			padding-block-start: 1.25rem;
		}
	}
</style>
