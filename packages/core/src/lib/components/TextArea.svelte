<script lang="ts">
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import { tick } from 'svelte';
	import FieldFrame from './FieldFrame.svelte';

	interface Props extends Omit<HTMLTextareaAttributes, 'value' | 'children'> {
		label: string;
		/** The id of your own visible label. The field then shows no label and is named by yours. */
		labelledBy?: string;
		value?: string;
		description?: string;
		error?: string;
		hideLabel?: boolean;
		/** Native initial row count; also the default minimum when growing. */
		rows?: number;
		minRows?: number;
		maxRows?: number;
		/** Grow with content, bounded by minRows/maxRows. */
		grow?: boolean;
		/** Native vertical resizing is available in fixed-size mode. */
		resize?: 'none' | 'vertical';
		variant?: 'text' | 'mono';
		class?: string;
	}

	let {
		label,
		labelledBy,
		value = $bindable(''),
		description,
		error,
		hideLabel = false,
		rows = 3,
		minRows = rows,
		maxRows = 10,
		grow = true,
		resize = 'vertical',
		variant = 'text',
		class: className,
		id,
		disabled = false,
		readonly = false,
		required = false,
		placeholder,
		wrap,
		'aria-describedby': describedBy,
		'aria-invalid': ariaInvalid,
		...rest
	}: Props = $props();

	function positiveRows(n: number, fallback: number) {
		return Number.isFinite(n) ? Math.max(1, Math.floor(n)) : fallback;
	}

	let minimum = $derived(positiveRows(minRows, 3));
	let maximum = $derived(Math.max(minimum, positiveRows(maxRows, 10)));
	let initial = $derived(Math.min(maximum, Math.max(minimum, positiveRows(rows, 3))));
	let invalid = $derived(!!error || (!!ariaInvalid && ariaInvalid !== 'false'));
	let control = $state<HTMLTextAreaElement>();

	// Native typing does not need intervention. For a focused control receiving a
	// changed value from the app, restore the previous selection after the DOM update.
	$effect.pre(() => {
		const element = control;
		const next = value;
		if (!element || element.value === next || element.ownerDocument.activeElement !== element)
			return;
		const { selectionStart, selectionEnd, selectionDirection } = element;
		void tick().then(() => {
			if (
				control === element &&
				element.ownerDocument.activeElement === element &&
				element.value === next
			) {
				element.setSelectionRange(
					Math.min(selectionStart, next.length),
					Math.min(selectionEnd, next.length),
					selectionDirection
				);
			}
		});
	});
</script>

<FieldFrame
	{label}
	{labelledBy}
	{id}
	{description}
	{error}
	{hideLabel}
	{required}
	{disabled}
	{invalid}
	{describedBy}
	class={['knead-text-area', className].filter(Boolean).join(' ')}
	data-knead="text-area"
	{variant}
>
	{#snippet children(field)}
		<div
			class="editor"
			data-grow={grow}
			data-wrap={wrap ?? 'soft'}
			data-mono={variant === 'mono'}
			data-resize={resize}
			style:--knead-text-area-min-rows={minimum}
			style:--knead-text-area-max-rows={maximum}
			data-mirror={value || placeholder || ''}
		>
			<textarea
				{...rest}
				{...field.naming}
				bind:this={control}
				bind:value
				{wrap}
				id={field.id}
				rows={initial}
				{disabled}
				{readonly}
				{required}
				{placeholder}
				aria-invalid={error ? true : ariaInvalid}
				aria-describedby={field.describedBy}></textarea>
		</div>
	{/snippet}
</FieldFrame>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.editor {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			flex: 1 1 auto;
			min-inline-size: 0;
			font: inherit;
			font-size: max(1rem, var(--knead-type-body-size, 1rem));
			line-height: var(--knead-type-body-leading, 1.4);
			--knead-text-area-padding: var(--knead-space-2, 0.5rem);
		}
		.editor[data-mono='true'] {
			font-family: var(--knead-font-mono, monospace);
		}
		textarea,
		.editor::after {
			grid-area: 1 / 1;
			box-sizing: border-box;
			inline-size: 100%;
			min-inline-size: 0;
			/* em-based fallback uses the same unitless leading even without lh support. */
			min-block-size: calc(
				var(--knead-text-area-min-rows) * var(--knead-type-body-leading, 1.4) * 1em + 2 *
					var(--knead-text-area-padding)
			);

			max-block-size: calc(
				var(--knead-text-area-max-rows) * var(--knead-type-body-leading, 1.4) * 1em + 2 *
					var(--knead-text-area-padding)
			);

			margin: 0;
			padding: var(--knead-text-area-padding) 0;
			border: 0;
			outline: none;
			background: transparent;
			color: inherit;
			font: inherit;
			white-space: pre-wrap;
			overflow-wrap: break-word;
		}
		@supports (height: 1lh) {
			textarea,
			.editor::after {
				min-block-size: calc(
					var(--knead-text-area-min-rows) * 1lh + 2 * var(--knead-text-area-padding)
				);
				max-block-size: calc(
					var(--knead-text-area-max-rows) * 1lh + 2 * var(--knead-text-area-padding)
				);
			}
		}
		.editor[data-wrap='off'] textarea,
		.editor[data-wrap='off']::after {
			white-space: pre;
			overflow-wrap: normal;
		}
		textarea {
			overflow: auto;
			resize: none;
		}
		textarea::placeholder {
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			opacity: 1;
		}
		textarea:disabled {
			cursor: not-allowed;
		}
		.editor[data-grow='false'][data-resize='vertical'] textarea {
			resize: vertical;
		}
		@supports (field-sizing: content) {
			.editor[data-grow='true'] textarea {
				field-sizing: content;
			}
		}
		/* For older engines, a non-accessible mirror determines the grid row's intrinsic height.
		   The trailing space keeps an empty last line represented without altering the native value. */
		@supports not (field-sizing: content) {
			.editor[data-grow='true']::after {
				content: attr(data-mirror) ' ';
				visibility: hidden;
				overflow: hidden;
				pointer-events: none;
			}
			.editor[data-grow='true'] textarea {
				block-size: 100%;
			}
		}
	}
</style>
