<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface MetadataListRow {
		readonly id: string;
		readonly label: string;
		readonly value?: string | number | null;
		readonly unit?: string;
		/** Visible action label, unique enough to identify the fact in context. */
		readonly copyLabel?: string;
	}

	export interface MetadataListProps {
		rows: readonly MetadataListRow[];
		emptyText?: string;
		unknownText?: string;
		/** Supplementary description content. The caller owns its accessibility. */
		detail?: Snippet<[MetadataListRow]>;
		/** Request to copy a supplied row. The caller owns the operation and feedback. */
		oncopy?: (row: MetadataListRow) => void;
		class?: string;
	}
</script>

<script lang="ts">
	import Button from './Button.svelte';

	let {
		rows,
		emptyText = 'Empty',
		unknownText = 'Unknown',
		detail,
		oncopy,
		class: className
	}: MetadataListProps = $props();
</script>

<dl class={className} data-knead="metadata-list">
	{#each rows as row (row.id)}
		<div class="fact">
			<dt>{row.label}</dt>
			<dd>
				{#if row.value == null}
					<span class="placeholder">{unknownText}</span>
				{:else if row.value === ''}
					<span class="placeholder">{emptyText}</span>
				{:else}
					<span class="value">{row.value}{row.unit ? ' ' + row.unit : ''}</span>
				{/if}
				{#if detail}{@render detail(row)}{/if}
				{#if oncopy && row.copyLabel?.trim() && row.value != null}
					<Button type="button" size="sm" variant="quiet" onclick={() => oncopy?.(row)}>
						{row.copyLabel}
					</Button>
				{/if}
			</dd>
		</div>
	{/each}
</dl>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		dl {
			container-type: inline-size;
			margin: 0;
			inline-size: 100%;
			min-inline-size: 0;
			max-inline-size: 100%;
			color: var(--knead-text, CanvasText);
			font-size: var(--knead-type-meta-size, 0.875rem);
			overflow-wrap: anywhere;
			-webkit-user-select: text;
			user-select: text;
		}

		.fact {
			display: grid;
			gap: var(--knead-space-1, 0.25rem) var(--knead-space-3, 0.75rem);
			padding-block: var(--knead-space-1, 0.25rem);
		}

		.fact + .fact {
			border-block-start: 1px solid var(--knead-border, GrayText);
		}

		@container (min-width: 22rem) {
			.fact {
				grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
			}
		}

		dt,
		.placeholder {
			color: var(--knead-text-secondary, CanvasText);
		}

		dd {
			display: grid;
			justify-items: start;
			gap: var(--knead-space-1, 0.25rem);
			min-inline-size: 0;
			margin: 0;
		}

		.value {
			white-space: pre-wrap;
		}
	}
</style>
