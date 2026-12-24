<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import type { FileInputEntry, FileInputSelection } from '../internal/file-input.js';

	export interface FileInputProps {
		label: string;
		/** The id of your own visible label. The field then shows no label and is named by yours. */
		labelledBy?: string;
		id?: string;
		class?: string;
		description?: string;
		error?: string;
		hideLabel?: boolean;
		/**
		 * Requirement on the owner queue: marked and announced (aria-required) on the picker, but not
		 * native `required`, because the transient picker is always empty.
		 */
		required?: boolean;
		disabled?: boolean;
		readonly?: boolean;
		multiple?: boolean;
		accept?: string;
		capture?: HTMLInputAttributes['capture'];
		dropzone?: boolean;
		entries?: readonly FileInputEntry[];
		chooseLabel?: string;
		emptyLabel?: string;
		/** An optional caller-owned, noninteractive thumbnail. */
		thumbnail?: Snippet<[FileInputEntry]>;
		'aria-describedby'?: string;
		'aria-invalid'?: HTMLInputAttributes['aria-invalid'];
		onfiles?: (selection: FileInputSelection) => void;
		onremove?: (id: string) => void;
		reselect?: boolean;
		/**
		 * Hides the picker well when your own button calls `open()`. The native input stays in the
		 * accessibility tree and Tab order, and the well shows while the keyboard is on it.
		 */
		hidePicker?: boolean;
		/** Leaves out the count, the required note and the file list: your app shows the files. */
		hideSelection?: boolean;
		/** Names the list of chosen files. Defaults to the label and "selected files". */
		selectionLabel?: string;
	}
</script>

<script lang="ts">
	import FieldFrame from './FieldFrame.svelte';
	import { fileSizeLabel } from '../internal/file-input.js';

	let {
		label,
		labelledBy,
		id,
		class: className,
		description,
		error,
		hideLabel = false,
		required = false,
		disabled = false,
		readonly = false,
		multiple = false,
		accept,
		capture,
		dropzone = false,
		entries = [],
		chooseLabel,
		emptyLabel = 'No files selected',
		thumbnail,
		'aria-describedby': describedBy,
		'aria-invalid': ariaInvalid,
		onfiles,
		onremove,
		reselect = true,
		hidePicker = false,
		hideSelection = false,
		selectionLabel
	}: FileInputProps = $props();

	const uid = $props.id();
	let input = $state<HTMLInputElement>();
	let pickerSurface = $state<HTMLDivElement>();
	let selectionList = $state<HTMLDivElement>();
	let dragging = $state(false);
	let replaceId: string | undefined;
	let openingReplacement = false;
	let canChoose = $derived(!disabled && !readonly && !!onfiles);
	let canRemove = $derived(!disabled && !readonly && !!onremove);
	let countLabel = $derived(
		entries.length === 0
			? emptyLabel
			: entries.length + (entries.length === 1 ? ' file selected' : ' files selected')
	);

	// A fieldset (including its first-legend exception) can disable the native
	// input without changing our props. Check the browser's actual state at intent time.
	function availablePicker(el: HTMLInputElement | undefined = input) {
		return canChoose && !!el && !el.matches(':disabled');
	}

	function clearPicker(el: HTMLInputElement) {
		replaceId = undefined;
		el.value = '';
		el.multiple = multiple;
	}

	function handleChoice(el: HTMLInputElement) {
		const files = Array.from(el.files ?? []);
		const target = replaceId;
		clearPicker(el);
		if (!availablePicker(el) || files.length === 0) return;
		onfiles?.({ files, origin: 'picker', ...(target === undefined ? {} : { replaceId: target }) });
	}

	/**
	 * Opens the file chooser, from a click or key handler of your own control. With the id of an
	 * entry, the choice replaces it. Does nothing while choosing is unavailable.
	 */
	export function open(entryId?: string) {
		const el = input;
		if (!el || !availablePicker(el)) return;
		if (entryId === undefined) {
			el.click();
			return;
		}
		replaceId = entryId;
		el.multiple = false;
		openingReplacement = true;
		try {
			el.click();
		} finally {
			openingReplacement = false;
		}
	}

	function primaryClick(el: HTMLInputElement) {
		if (!openingReplacement) clearPicker(el);
	}

	function over(event: DragEvent) {
		// Contain file/URL drops on this well only, including when editing is unavailable.
		event.preventDefault();
		const allowed = dropzone && availablePicker() && event.dataTransfer?.types.includes('Files');
		if (event.dataTransfer) event.dataTransfer.dropEffect = allowed ? 'copy' : 'none';
		dragging = !!allowed;
	}

	function leave(event: DragEvent) {
		const next = event.relatedTarget;
		const well = event.currentTarget as HTMLElement;
		if (!(next instanceof Node) || !well.contains(next)) dragging = false;
	}

	function drop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		if (input) clearPicker(input);
		if (!dropzone || !availablePicker()) return;
		const files = Array.from(event.dataTransfer?.files ?? []);
		if (files.length) onfiles?.({ files, origin: 'drop' });
	}

	// Listen on the private FieldFrame control well, including its border.
	// The native picker is the equivalent keyboard path; the well is not a
	// second interactive control. Never install a page-wide drop handler.
	$effect(() => {
		const well = pickerSurface?.parentElement;
		if (!well) return;
		well.addEventListener('dragenter', over);
		well.addEventListener('dragover', over);
		well.addEventListener('dragleave', leave);
		well.addEventListener('drop', drop);
		return () => {
			well.removeEventListener('dragenter', over);
			well.removeEventListener('dragover', over);
			well.removeEventListener('dragleave', leave);
			well.removeEventListener('drop', drop);
		};
	});

	// A queued occurrence is caller-owned. Restore focus only when the focused
	// row is actually removed, or its control is about to become unavailable.
	$effect.pre(() => {
		const ids = entries.map((entry) => entry.id);
		const picker = input;
		const list = selectionList;
		const choose = canChoose;
		const remove = canRemove;
		const replace = reselect;
		if (!list || !picker) return;
		const focused = list.querySelector<HTMLButtonElement>('button:focus');
		const row = focused?.closest<HTMLElement>('[data-file-id]');
		const lost =
			row &&
			(!ids.includes(row.dataset.fileId ?? '') ||
				(focused?.dataset.action === 'remove' ? !remove : !choose || !replace));
		if (lost || (picker.matches(':focus') && !choose)) {
			if (choose && !picker.disabled) picker.focus();
			else list.focus();
		}
	});
</script>

<div class={['file-field', className]} data-picker={hidePicker ? 'hidden' : 'shown'}>
	<FieldFrame
		{label}
		{labelledBy}
		{id}
		{description}
		{error}
		{hideLabel}
		{required}
		{disabled}
		invalid={!!error || (!!ariaInvalid && ariaInvalid !== 'false')}
		describedBy={[
			describedBy,
			!hideSelection && uid + '-queue',
			!hideSelection && required && uid + '-required'
		]
			.filter(Boolean)
			.join(' ')}
		data-knead="file-input"
		variant="file"
	>
		{#snippet children(field)}
			<div
				class="picker"
				bind:this={pickerSurface}
				data-dragging={dragging && dropzone && canChoose}
				data-unavailable={!canChoose}
			>
				<input
					{...field.naming}
					bind:this={input}
					id={field.id}
					type="file"
					{accept}
					{capture}
					{multiple}
					disabled={!canChoose}
					aria-describedby={field.describedBy}
					aria-required={required || undefined}
					aria-invalid={error ? true : ariaInvalid}
					onclick={(event) => primaryClick(event.currentTarget)}
					onchange={(event) => handleChoice(event.currentTarget)}
					oncancel={(event) => clearPicker(event.currentTarget)}
				/>
				<span class="picker-copy" aria-hidden="true">
					<span class="choose normal-copy"
						>{readonly
							? 'Read-only selection'
							: !canChoose
								? 'Selection unavailable'
								: (chooseLabel ?? (multiple ? 'Choose files' : 'Choose file'))}</span
					>
					<span class="choose inherited-disabled-copy">Selection unavailable</span>
					{#if dropzone && canChoose}<span class="hint">or drop here</span>{/if}
				</span>
			</div>
		{/snippet}
	</FieldFrame>
	{#if !hideSelection}
		<div
			class="selection"
			bind:this={selectionList}
			role={entries.length ? 'group' : undefined}
			aria-label={entries.length
				? (selectionLabel ?? (labelledBy ? 'Selected files' : label + ' selected files'))
				: undefined}
			aria-describedby={entries.length ? uid + '-queue' : undefined}
			tabindex="-1"
		>
			<p class="summary" id={uid + '-queue'} role="status">
				{countLabel}{readonly ? ' · Read-only' : disabled ? ' · Unavailable' : ''}
			</p>
			{#if required}<p class="summary" id={uid + '-required'}>
					At least one file is required.
				</p>{/if}
			{#if entries.length}
				<ul class="queue" role="list">
					{#each entries as entry, i (entry.id)}
						<li data-file-id={entry.id}>
							{#if thumbnail}<div class="thumbnail">{@render thumbnail(entry)}</div>{/if}
							<div class="facts">
								<span class="filename">{entry.file.name}</span>
								<span class="metadata" title={entry.file.size + ' bytes'}
									>{fileSizeLabel(entry.file.size)} · {entry.file.type || 'Unknown type'}</span
								>
							</div>
							{#if (reselect && onfiles) || onremove}
								<div class="actions">
									{#if reselect && onfiles}
										<button
											type="button"
											data-action="reselect"
											aria-label={'Reselect file ' + (i + 1) + ': ' + entry.file.name}
											disabled={!canChoose}
											onclick={() => open(entry.id)}>Reselect</button
										>
									{/if}
									{#if onremove}
										<button
											type="button"
											data-action="remove"
											aria-label={'Remove file ' + (i + 1) + ': ' + entry.file.name}
											disabled={!canRemove}
											onclick={() => {
												if (canRemove) onremove?.(entry.id);
											}}>Remove</button
										>
									{/if}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.file-field {
			display: grid;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			font-family: var(--knead-font-body, inherit);
		}
		/* Align the native hit area and its drop listeners to the entire well. */
		.file-field :global([data-knead='file-input'] .control) {
			padding-inline: 0;
			align-items: stretch;
		}
		/* Unlike a native disabled input's label, this visible picker caption is
		   separate text. Preserve its contrast on the shared muted disabled well. */
		.file-field :global([data-knead='file-input'][data-disabled='true'] .control) {
			opacity: 1;
		}
		.file-field[data-picker='hidden'] {
			position: relative;
		}
		/* While the keyboard is on it the well lies over what follows, so revealing it moves nothing. */
		.file-field[data-picker='hidden'] :global([data-knead='file-input'] .control) {
			position: absolute;
			inset-inline: 0;
			z-index: 1;
		}
		.file-field[data-picker='hidden']
			:global([data-knead='file-input'] .control:not(:has(input:focus-visible))) {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			min-block-size: 0;
			overflow: hidden;
			border: 0;
			clip-path: inset(50%);
		}
		.picker {
			position: relative;
			display: grid;
			align-items: center;
			flex: 1 1 0;
			min-inline-size: 0;
			min-block-size: var(--knead-control-size, 2.75rem);
			padding-block: var(--knead-space-2, 0.5rem);
			padding-inline: var(--knead-space-3, 0.75rem);
			box-sizing: border-box;
			cursor: pointer;
		}
		.picker[data-unavailable='true'],
		.picker:has(input:disabled) {
			cursor: not-allowed;
		}
		.inherited-disabled-copy {
			display: none;
		}
		.picker[data-unavailable='false']:has(input:disabled) .normal-copy,
		.picker:has(input:disabled) .hint {
			display: none;
		}
		.picker[data-unavailable='false']:has(input:disabled) .inherited-disabled-copy {
			display: inline;
		}
		.picker[data-dragging='true']:not(:has(input:disabled)) {
			outline: 2px dashed var(--knead-focus, #805229);
			outline-offset: -2px;
			border-radius: var(--knead-radius-element, 0.75rem);
		}
		input {
			position: absolute;
			inset: 0;
			inline-size: 100%;
			block-size: 100%;
			opacity: 0;
			cursor: inherit;
			font-size: 1rem;
		}
		input:disabled {
			pointer-events: none;
		}
		.picker-copy {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: var(--knead-space-2, 0.5rem);
			pointer-events: none;
			overflow-wrap: anywhere;
		}
		.choose {
			font-size: max(1rem, var(--knead-type-body-size, 1rem));
			font-weight: var(--knead-type-label-weight, 650);
		}
		.hint,
		.summary,
		.metadata {
			color: var(--knead-text-secondary, #696158);
			font-size: max(0.8rem, var(--knead-type-meta-size, 0.8rem));
			line-height: 1.5;
			overflow-wrap: anywhere;
		}
		.selection {
			min-inline-size: 0;
			display: grid;
			gap: var(--knead-space-1, 0.25rem);
		}
		.selection:focus {
			outline: 2px solid var(--knead-focus, #805229);
			outline-offset: 2px;
		}
		.summary {
			margin: 0;
		}
		.queue {
			list-style: none;
			margin: 0;
			padding: 0;
			display: grid;
			gap: var(--knead-space-2, 0.5rem);
		}
		li {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			padding: var(--knead-space-2, 0.5rem);
			border: 1px solid var(--knead-border, #d2cbc0);
			border-radius: var(--knead-radius-element, 0.75rem);
			background: var(--knead-surface-raised, #fff);
		}
		.thumbnail {
			flex: 0 1 auto;
			max-inline-size: 100%;
			min-inline-size: 0;
		}
		.facts {
			flex: 1 1 10ch;
			min-inline-size: 0;
			display: grid;
			gap: var(--knead-space-1, 0.25rem);
		}
		.filename {
			font-size: max(0.875rem, var(--knead-type-label-size, 0.875rem));
			font-weight: var(--knead-type-label-weight, 650);
			overflow-wrap: anywhere;
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			max-inline-size: 100%;
			gap: var(--knead-space-1, 0.25rem);
		}
		button {
			min-block-size: var(--knead-control-size, 2.75rem);
			max-inline-size: 100%;
			padding: var(--knead-space-1, 0.25rem) var(--knead-space-2, 0.5rem);
			border: 1px solid transparent;
			border-radius: var(--knead-radius-element, 0.75rem);
			background: transparent;
			color: inherit;
			font: inherit;
			font-size: max(0.875rem, var(--knead-type-label-size, 0.875rem));
			overflow-wrap: anywhere;
			cursor: pointer;
		}
		button:focus-visible {
			outline: 2px solid var(--knead-focus, #805229);
			outline-offset: -2px;
		}
		button:disabled {
			opacity: 0.55;
			cursor: not-allowed;
		}
		@media (hover: hover) {
			button:not(:disabled):hover {
				background: var(--knead-surface-muted, #e9e4dc);
			}
		}
		@media (pointer: coarse) {
			button,
			.picker {
				min-block-size: 44px;
			}
			button {
				min-inline-size: 44px;
			}
		}
		@media (forced-colors: active) {
			li,
			button {
				border-color: ButtonText;
			}
			.picker[data-dragging='true'],
			button:focus-visible,
			.selection:focus {
				outline-color: Highlight;
			}
		}
	}
</style>
