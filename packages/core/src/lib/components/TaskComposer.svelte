<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	let {
		value,
		label = 'Task brief',
		placeholder = 'Describe the result you want…',
		hint,
		action = 'Prepare draft',
		busy = false,
		disabled = false,
		readOnly = false,
		canSubmit = true,
		maxlength = 3000,
		oninput,
		onsubmit,
		children
	}: {
		value: string;
		label?: string;
		placeholder?: string;
		hint?: string;
		action?: string;
		busy?: boolean;
		disabled?: boolean;
		readOnly?: boolean;
		canSubmit?: boolean;
		maxlength?: number;
		oninput: (value: string) => void;
		onsubmit: () => void;
		children?: Snippet;
	} = $props();
	const uid = $props.id();
</script>

<form
	data-knead="task-composer"
	onsubmit={(event) => {
		event.preventDefault();
		if (!disabled && !busy && canSubmit) onsubmit();
	}}
>
	<label for={uid}>{label}</label><textarea
		id={uid}
		{value}
		{placeholder}
		{maxlength}
		readonly={readOnly}
		disabled={disabled || busy}
		aria-describedby={hint ? `${uid}-hint` : undefined}
		oninput={(event) => oninput(event.currentTarget.value)}></textarea>
	{#if hint}<p id={`${uid}-hint`}>{hint}</p>{/if}
	{@render children?.()}
	<div class="submit">
		<Button type="submit" variant="primary" {busy} disabled={disabled || busy || !canSubmit}
			>{action}</Button
		>
	</div>
</form>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		form {
			min-inline-size: 0;
			font-family: var(--knead-font-body, inherit);
			color: var(--knead-text, #292825);
		}
		label {
			display: block;
			font-size: 0.875rem;
			font-weight: 650;
			margin-block-end: 0.65rem;
		}
		textarea {
			display: block;
			box-sizing: border-box;
			inline-size: 100%;
			min-block-size: 8rem;
			padding: 1rem;
			font: inherit;
			font-size: 1rem;
			line-height: 1.65;
			color: var(--knead-text, #292825);
			background: var(--knead-surface-raised, #fffefa);
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: var(--knead-radius-md, 0.85rem);
			resize: vertical;
		}
		textarea:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 3px;
		}
		textarea::placeholder {
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			opacity: 1;
		}
		p {
			margin: 0.6rem 0;
			font-size: 0.75rem;
			line-height: 1.6;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
		}
		.submit {
			display: flex;
			justify-content: flex-start;
			margin-block-start: 1rem;
		}
	}
</style>
