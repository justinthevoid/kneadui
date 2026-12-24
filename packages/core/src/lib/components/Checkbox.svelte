<script module lang="ts">
	import type { Outcome } from '../types.js';
	export interface CheckboxProps {
		label: string;
		/** The id of your own visible label. The field then shows no label and is named by yours. */
		labelledBy?: string;
		outcome: Outcome<boolean | 'mixed'>;
		onchange?: (value: boolean) => void;
		id?: string;
		description?: string;
		error?: string;
		hideLabel?: boolean;
		required?: boolean;
		disabled?: boolean;
		readonly?: boolean;
		describedBy?: string;
		class?: string;
		/** `inline` puts the box and its label on one row with no frame, for dense forms. */
		layout?: 'field' | 'inline';
		/** Replace "Checked", "Unchecked" and "Mixed", in the state text and any pending caption. */
		onLabel?: string;
		offLabel?: string;
		mixedLabel?: string;
		/**
		 * Leaves out the state text beside the box; the box still shows it. Hidden by default in the
		 * inline layout. A value nobody has confirmed always says so.
		 */
		hideState?: boolean;
	}
</script>

<script lang="ts">
	import SettingBoolean from './SettingBoolean.svelte';
	let {
		label,
		labelledBy,
		outcome,
		onchange,
		id,
		description,
		error,
		hideLabel,
		required,
		disabled,
		readonly,
		describedBy,
		class: className,
		layout = 'field',
		onLabel,
		offLabel,
		mixedLabel,
		hideState = layout === 'inline'
	}: CheckboxProps = $props();
</script>

<SettingBoolean
	kind="checkbox"
	{label}
	{labelledBy}
	{outcome}
	{onchange}
	{id}
	{description}
	{error}
	{hideLabel}
	{required}
	{disabled}
	{readonly}
	{describedBy}
	class={className}
	{layout}
	{onLabel}
	{offLabel}
	{mixedLabel}
	{hideState}
/>
