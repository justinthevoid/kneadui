<script module lang="ts">
	export interface ContextSource {
		id: string;
		title: string;
		detail?: string;
		image?: string;
	}
</script>

<script lang="ts">
	let {
		sources,
		selected = [],
		onselect,
		disabled = false,
		label = 'Context sources',
		empty = 'No sources selected.'
	}: {
		sources: ContextSource[];
		selected?: string[];
		onselect?: (id: string, checked: boolean) => void;
		disabled?: boolean;
		label?: string;
		empty?: string;
	} = $props();
</script>

<ul aria-label={label} data-knead="context-sources">
	{#each sources as source (source.id)}<li>
			{#snippet content()}{#if source.image}<img
						src={source.image}
						alt=""
						loading="lazy"
					/>{/if}<span
					><strong>{source.title}</strong>{#if source.detail}<small>{source.detail}</small
						>{/if}</span
				>{/snippet}
			{#if onselect}<label
					><input
						type="checkbox"
						aria-label={`Select ${source.title}`}
						checked={selected.includes(source.id)}
						{disabled}
						onchange={(event) => onselect?.(source.id, event.currentTarget.checked)}
					/>{@render content()}</label
				>{:else}<div class="source">{@render content()}</div>{/if}
		</li>{:else}<li class="empty">{empty}</li>{/each}
</ul>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		ul {
			list-style: none;
			display: grid;
			gap: 0.6rem;
			margin: 0;
			padding: 0;
			color: var(--knead-text, #292825);
			font-family: var(--knead-font-body, inherit);
		}
		li {
			min-inline-size: 0;
		}
		label,
		.source {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			padding: 0.75rem;
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: var(--knead-radius-sm, 0.5rem);
			min-block-size: 3rem;
			overflow-wrap: anywhere;
		}
		label {
			cursor: pointer;
		}
		span {
			min-inline-size: 0;
			flex: 1;
		}
		strong {
			font-size: 0.85rem;
			line-height: 1.5;
		}
		small {
			display: block;
			font-size: 0.75rem;
			line-height: 1.6;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			white-space: pre-wrap;
		}
		img {
			inline-size: 3rem;
			block-size: 3rem;
			object-fit: cover;
			border-radius: var(--knead-radius-sm, 0.5rem);
			flex: none;
		}
		input {
			inline-size: 1.15rem;
			block-size: 1.15rem;
			min-block-size: 0;
			flex: none;
			margin: 0;
			accent-color: var(--knead-accent, #745845);
		}
		input:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 3px;
		}
		.empty {
			font-size: 0.8rem;
			line-height: 1.6;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
		}
	}
</style>
