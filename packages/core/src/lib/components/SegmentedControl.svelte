<script lang="ts" module>
	export interface SegmentedOption {
		/** Stable value reported on change. */
		value: string;
		label: string;
		disabled?: boolean;
		/** Override the visible option text's accessible name. */
		ariaLabel?: string;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import RadioChoices from './RadioChoices.svelte';

	interface Props {
		label: string;
		options: readonly SegmentedOption[];
		value?: string;
		onchange?: (value: string) => void;
		hideLabel?: boolean;
		disabled?: boolean;
		size?: 'sm' | 'md';
		item?: Snippet<[SegmentedOption, boolean]>;
		name?: string;
		class?: string;
	}

	let {
		label,
		options,
		value = $bindable(),
		onchange,
		hideLabel = false,
		disabled = false,
		size = 'md',
		item,
		name,
		class: className
	}: Props = $props();
</script>

<RadioChoices
	{label}
	{options}
	bind:value
	{onchange}
	{hideLabel}
	{disabled}
	{size}
	{item}
	{name}
	class={className}
	appearance="segmented"
	orientation="horizontal"
/>
