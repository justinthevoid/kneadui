<script lang="ts">
	import { Label } from 'bits-ui';
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		/**
		 * The id of the app's own visible label. The frame then renders no label of its own, and the
		 * control takes its name from that element (`label` is the fallback if the id is missing).
		 */
		labelledBy?: string | null;
		id?: string | null;
		description?: string;
		error?: string;
		hideLabel?: boolean;
		required?: boolean | null;
		disabled?: boolean | null;
		invalid?: boolean;
		describedBy?: string | null;
		class?: string;
		'data-knead': string;
		variant: string;
		children: Snippet<
			[
				{
					id: string;
					describedBy: string | undefined;
					naming: { 'aria-labelledby'?: string; 'aria-label'?: string };
				}
			]
		>;
	}

	let {
		label,
		labelledBy,
		id,
		description,
		error,
		hideLabel = false,
		required = false,
		disabled = false,
		invalid = false,
		describedBy,
		class: className,
		'data-knead': part,
		variant,
		children
	}: Props = $props();

	const uid = $props.id();
	let controlId = $derived(id ?? uid + '-input');
	let descriptions = $derived(
		[describedBy, description && uid + '-description', error && uid + '-error']
			.filter(Boolean)
			.join(' ') || undefined
	);
	// Spread over the native control's attributes. Empty while the frame's own label names it.
	let naming: { 'aria-labelledby'?: string; 'aria-label'?: string } = $derived(
		labelledBy ? { 'aria-labelledby': labelledBy, 'aria-label': label } : {}
	);
</script>

<div
	class={['knead-field-frame', className]}
	data-knead={part}
	data-variant={variant}
	data-invalid={invalid || !!error}
	data-disabled={!!disabled}
>
	{#if !labelledBy}
		<Label.Root for={controlId} class={['label', hideLabel && 'visually-hidden']}>
			{label}{#if required}<span class="required-mark" aria-hidden="true"> · Required</span>{/if}
		</Label.Root>
	{/if}
	{#if description}
		<p id={uid + '-description'} class="description">{description}</p>
	{/if}
	<div class="control">
		{@render children({ id: controlId, describedBy: descriptions, naming })}
	</div>
	<!-- Always present, so an error that appears is announced, once, by the text people see. -->
	<div
		class={['error-region', !error && 'visually-hidden']}
		role="status"
		aria-atomic="true"
		data-file-error-announcement={part === 'file-input' ? '' : undefined}
	>
		{#if error}
			<p id={uid + '-error'} class="error">
				<span class="error-mark" aria-hidden="true"></span>{error}
			</p>
		{/if}
	</div>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-field-frame {
			display: grid;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, inherit);
		}
		.knead-field-frame > :global(.label) {
			font-size: max(0.875rem, var(--knead-type-label-size, 0.875rem));
			font-weight: var(--knead-type-label-weight, 650);
			line-height: 1.4;
			overflow-wrap: anywhere;
		}
		.knead-field-frame > :global(.visually-hidden),
		.error-region.visually-hidden {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.required-mark {
			font-weight: 400;
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
		}
		.description,
		.error {
			margin: 0;
			font-size: max(0.8rem, var(--knead-type-meta-size, 0.8rem));
			line-height: 1.5;
			overflow-wrap: anywhere;
		}
		.description {
			margin-block-start: calc(var(--knead-space-1, 0.25rem) * -1);
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
		}
		.control {
			display: flex;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			min-block-size: var(--knead-control-size, 2.75rem);
			padding-inline: var(--knead-space-3, 0.75rem);
			box-sizing: border-box;
			border: 1px solid var(--knead-text-secondary, #696158);
			/* A form control is not a decorative hairline: keep its boundary visible. */
			border-color: color-mix(
				in srgb,
				var(--knead-text-secondary, #696158) 85%,
				var(--knead-border, #d2cbc0)
			);
			border-radius: var(--knead-radius-md, 1rem);
			background: var(--knead-surface-raised, #fff);
			cursor: text;
		}
		[data-variant='search'] .control {
			border-radius: var(--knead-radius-pill, 999px);
		}
		[data-knead='text-area'] .control {
			border-radius: var(--knead-radius-element, var(--knead-radius-md, 1rem));
		}
		.control:focus-within {
			outline: 3px solid var(--knead-focus, #805229);
			outline-offset: 2px;
		}
		[data-invalid='true'] .control {
			border-color: var(--knead-danger, #a52d2b);
			border-width: 2px;
			padding-inline: calc(var(--knead-space-3, 0.75rem) - 1px);
		}
		[data-disabled='true'] .control {
			cursor: not-allowed;
			opacity: 0.55;
			background: var(--knead-surface-muted, #e9e4dc);
		}
		.error {
			display: flex;
			align-items: baseline;
			gap: var(--knead-space-2, 0.5rem);
			color: var(--knead-danger, #a52d2b);
			font-weight: 600;
		}
		.error-mark {
			inline-size: 0.5rem;
			block-size: 0.5rem;
			flex: none;
			transform: translateY(-0.05rem) rotate(45deg);
			border-radius: 1px;
			background: currentColor;
		}
		/*
		 * Inline: the control's mark and its label share one row, with no well around them. The control
		 * covers the whole row and the label lies over it, so the row is one target. The control lays
		 * its mark and any state text on the same three columns.
		 */
		.knead-field-frame[data-variant='inline'] {
			--inline-row: max(2rem, var(--knead-target-size, 0px));
			grid-template-columns: 1.375rem minmax(0, 1fr) auto;
			gap: 0 var(--knead-space-2, 0.5rem);
		}
		.knead-field-frame[data-variant='inline'] > :global(.label) {
			grid-area: 1 / 2;
			position: relative;
			z-index: 1;
			cursor: pointer;
			padding-block: calc((var(--inline-row) - 1.4em) / 2);
		}
		.knead-field-frame[data-variant='inline'] .control {
			grid-area: 1 / 1 / 2 / -1;
			display: grid;
			grid-template-columns: subgrid;
			min-block-size: 0;
			padding: 0;
			border: 0;
			outline: none;
			background: transparent;
		}
		.knead-field-frame[data-variant='inline'] .description {
			grid-area: 2 / 2 / 3 / -1;
			margin-block: calc((var(--inline-row) - 1.25rem) / -2 + 0.125rem)
				var(--knead-space-1, 0.25rem);
		}
		.knead-field-frame[data-variant='inline'] .error-region {
			grid-column: 2 / -1;
		}
		.knead-field-frame[data-variant='inline'][data-disabled='true'] > :global(.label) {
			opacity: 0.55;
			cursor: default;
		}
		@media (forced-colors: active) {
			.control {
				/* Use the system canvas/text pair together. In WebKit a dark
				   scope can otherwise retain light text on a forced ButtonFace. */
				background: Canvas;
				color: CanvasText;
				border-color: ButtonText;
			}
			.control:focus-within {
				outline-color: Highlight;
			}
			[data-invalid='true'] .control {
				border-color: CanvasText;
				border-style: double;
				border-width: 3px;
			}
			.knead-field-frame[data-variant='inline'][data-disabled='true'] > :global(.label) {
				color: GrayText;
				opacity: 1;
			}
		}
	}
</style>
