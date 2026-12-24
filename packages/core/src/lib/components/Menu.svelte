<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { ButtonProps } from './Button.svelte';

	export interface MenuProps {
		/** The trigger's text; it names the menu too. */
		label: string;
		open?: boolean;
		/** Fires with the new state on every open and close. */
		onOpenChange?: (open: boolean) => void;
		/** The trigger Button's variant. */
		variant?: ButtonProps['variant'];
		/** The trigger Button's size. */
		size?: ButtonProps['size'];
		/** Where a floating menu opens from its trigger. */
		side?: 'top' | 'right' | 'bottom' | 'left';
		align?: 'start' | 'center' | 'end';
		/** Trigger contents in place of `label`; `label` still names the menu. */
		trigger?: Snippet;
		/** The menu's MenuItem and MenuSeparator children. */
		children: Snippet;
		class?: string;
		/** The menu's root element, bindable. */
		ref?: HTMLElement | null;
	}
</script>

<script lang="ts">
	// Ported from shadcn-svelte's dropdown-menu (MIT, licenses/shadcn-svelte-LICENSE) onto Bits UI's
	// DropdownMenu. The menu itself, floating or inline, is internal/MenuPanel.svelte.
	import { DropdownMenu as BitsMenu } from 'bits-ui';
	import { useKneadHost } from '../host/context.svelte.js';
	import MenuPanel from '../internal/MenuPanel.svelte';
	import Button from './Button.svelte';

	let {
		label,
		open = $bindable(false),
		onOpenChange,
		variant = 'secondary',
		size,
		side = 'bottom',
		align = 'start',
		trigger,
		children,
		class: className = '',
		ref = $bindable(null)
	}: MenuProps = $props();

	const uid = $props.id();
	const triggerId = `${uid}-trigger`;
	const port = useKneadHost();
	// Named by its trigger; by `label` when a snippet draws the trigger.
	let naming = $derived(trigger ? { 'aria-label': label } : { 'aria-labelledby': triggerId });
</script>

<div
	bind:this={ref}
	class={['knead-menu', className]}
	data-knead="menu"
	data-placement={port.can('floatingPanels') ? 'floating' : 'inline'}
	data-state={open ? 'open' : 'closed'}
>
	<BitsMenu.Root bind:open onOpenChange={(next) => onOpenChange?.(next)}>
		<BitsMenu.Trigger id={triggerId}>
			{#snippet child({ props })}
				<Button {...props} {variant} {size}>
					{#if trigger}{@render trigger()}{:else}{label}{/if}
				</Button>
			{/snippet}
		</BitsMenu.Trigger>
		<MenuPanel {open} {naming} {side} {align} origin={ref} {children} />
	</BitsMenu.Root>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-menu {
			display: inline-flex;
			flex-direction: column;
			align-items: flex-start;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			max-inline-size: 100%;
		}
	}
</style>
