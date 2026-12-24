<script module lang="ts">
	import type { Outcome } from '../types.js';
	export interface SwitchProps {
		label: string;
		/** The id of your own visible label. The field then shows no label and is named by yours. */
		labelledBy?: string;
		outcome: Outcome<boolean>;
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
		onLabel?: string;
		offLabel?: string;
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
		onLabel,
		offLabel
	}: SwitchProps = $props();
</script>

<SettingBoolean
	kind="switch"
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
	{onLabel}
	{offLabel}
/>
