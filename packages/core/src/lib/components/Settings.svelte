<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export interface SettingsSection {
		/** Stable, document-unique ID for the heading and optional fragment navigation. */
		readonly id: string;
		readonly label: string;
		readonly description?: string;
		readonly rows: Snippet;
	}

	export interface SettingsProps {
		sections: readonly SettingsSection[];
		header?: Snippet;
		navigation?: Snippet;
		headingLevel?: 2 | 3 | 4 | 5 | 6;
		/** Turn off when the surrounding host shell already reserves the bottom inset. */
		reserveBottomInset?: boolean;
	}
</script>

<script lang="ts">
	import { useKneadHost } from '../host/context.svelte.js';

	let {
		sections,
		header,
		navigation,
		headingLevel = 2,
		reserveBottomInset = true
	}: SettingsProps = $props();

	const host = useKneadHost();
	const headingTag = $derived(`h${headingLevel}`);
	const inset = $derived(
		reserveBottomInset && host.bottomInset > 0 ? `${host.bottomInset}px` : undefined
	);
</script>

<div class="settings" data-knead="settings" style:padding-block-end={inset}>
	{#if header}{@render header()}{/if}
	{#if navigation}{@render navigation()}{/if}
	{#each sections as section (section.id)}
		<section aria-labelledby={section.id} class="section">
			<div class="intro">
				<svelte:element this={headingTag} id={section.id} tabindex="-1">
					{section.label}
				</svelte:element>
				{#if section.description}<p>{section.description}</p>{/if}
			</div>
			<div class="rows">
				{@render section.rows()}
			</div>
		</section>
	{/each}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.settings {
			container: knead-settings / inline-size;
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			gap: var(--knead-space-4, 1rem);
			min-inline-size: 0;
			inline-size: 100%;
			box-sizing: border-box;
			color: var(--knead-text, inherit);
			font-family: var(--knead-font-body, inherit);
			overflow-wrap: anywhere;
		}
		.section {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			align-items: start;
			gap: var(--knead-space-4, 1rem);
			border-block-start: 1px solid var(--knead-border, currentColor);
			padding-block: var(--knead-space-4, 1rem);
		}
		.rows {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			gap: var(--knead-space-4, 1rem);
			min-inline-size: 0;
		}
		.intro > :first-child {
			margin: 0;
			font-size: var(--knead-type-section-size, 1.25rem);
			font-weight: var(--knead-type-section-weight, 650);
		}
		.intro > :first-child:focus-visible {
			outline: 2px solid var(--knead-focus, currentColor);
			outline-offset: 2px;
		}
		p {
			margin: var(--knead-space-2, 0.5rem) 0 0;
			color: var(--knead-text-secondary, currentColor);
		}
		/* Links in the header and the navigation, which the browser would make its own blue. */
		.settings > :global(a),
		.settings > :global(:not(section)) :global(a) {
			color: var(--knead-text, inherit);
		}
		@container knead-settings (inline-size >= 42rem) {
			.section {
				grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
				column-gap: var(--knead-space-6, 1.5rem);
			}
		}
	}
</style>
