<script lang="ts" module>
	import type { ChoiceOption } from './RadioChoices.svelte';
	export type RadioOption = ChoiceOption;
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import RadioChoices from './RadioChoices.svelte';

	interface Props {
		label: string;
		options: readonly RadioOption[];
		value?: string;
		onchange?: (value: string) => void;
		/** Hides the group's visible name and still speaks it. */
		hideLabel?: boolean;
		disabled?: boolean;
		orientation?: 'horizontal' | 'vertical';
		/** Leaves out each choice's circle. The selected choice takes a selected Chip's edge and fill. */
		hideIndicator?: boolean;
		/** `stacked` puts an option's number above its label. */
		layout?: 'row' | 'stacked';
		/** automatic chooses as the arrow keys move; manual waits for Space or Enter. */
		activation?: 'automatic' | 'manual';
		item?: Snippet<[RadioOption, boolean]>;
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
		orientation = 'vertical',
		hideIndicator = false,
		layout = 'row',
		activation = 'automatic',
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
	{orientation}
	{hideIndicator}
	{layout}
	{activation}
	{item}
	{name}
	class={className}
	appearance="radio"
/>
