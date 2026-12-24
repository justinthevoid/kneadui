<script module lang="ts">
	export interface CodeBlockProps {
		/** Literal text to display and pass to the copy handler. */
		text: string;
		/** Accessible name of the scrollable region. */
		label: string;
		/** CSS length. Defaults to 16rem. */
		maxHeight?: string;
		selectLabel?: string;
		copyLabel?: string;
		/** Explicit request. The caller performs copying and owns feedback. */
		oncopy?: (text: string) => void;
		class?: string;
	}
</script>

<script lang="ts">
	import Button from './Button.svelte';

	let {
		text,
		label,
		maxHeight,
		selectLabel = 'Select text',
		copyLabel = 'Copy text',
		oncopy,
		class: className
	}: CodeBlockProps = $props();
	let code = $state<HTMLElement | null>(null);

	function selectText() {
		if (!code) return;
		const selection = code.ownerDocument.getSelection();
		if (!selection) return;
		const range = code.ownerDocument.createRange();
		range.selectNodeContents(code);
		selection.removeAllRanges();
		selection.addRange(range);
	}
</script>

<div class={['code-block', className]} data-knead="code-block">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex (native keyboard scrolling needs a tab stop) -->
	<div
		class="viewport"
		role="region"
		aria-label={label}
		dir="ltr"
		tabindex={0}
		style:max-block-size={maxHeight}
	>
		<pre><code bind:this={code}>{text}</code></pre>
	</div>
	{#if text !== ''}
		<div class="actions">
			<Button type="button" size="sm" variant="quiet" onclick={selectText}>{selectLabel}</Button>
			{#if oncopy}
				<Button type="button" size="sm" variant="quiet" onclick={() => oncopy?.(text)}>
					{copyLabel}
				</Button>
			{/if}
		</div>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.code-block {
			display: grid;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			max-inline-size: 100%;
		}

		.viewport {
			min-inline-size: 0;
			max-block-size: 16rem;
			overflow: auto;
			scroll-behavior: auto;
			color: var(--knead-text, CanvasText);
			background: var(--knead-surface-muted, Canvas);
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-inner, 0.5rem);
			-webkit-user-select: text;
			user-select: text;
		}

		.viewport:focus-visible {
			outline: 2px solid var(--knead-focus, Highlight);
			outline-offset: -2px;
		}

		pre {
			inline-size: max-content;
			margin: 0;
			padding: var(--knead-space-3, 0.75rem);
			font-family: var(--knead-font-mono, monospace);
			font-size: var(--knead-type-meta-size, 0.875rem);
			white-space: pre;
		}

		code {
			font: inherit;
		}

		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: var(--knead-space-2, 0.5rem);
		}
	}
</style>
