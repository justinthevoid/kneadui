<script module lang="ts">
	import type { Outcome } from '../types.js';
	export interface SelectOption {
		readonly value: string;
		readonly label: string;
		readonly disabled?: boolean;
	}
	export interface SelectProps {
		label: string;
		/** The id of your own visible label. The field then shows no label and is named by yours. */
		labelledBy?: string;
		options: readonly SelectOption[];
		outcome: Outcome<string>;
		onchange?: (value: string) => void;
		id?: string;
		description?: string;
		error?: string;
		hideLabel?: boolean;
		required?: boolean;
		disabled?: boolean;
		readonly?: boolean;
		describedBy?: string;
		placeholder?: string;
		class?: string;
	}
</script>

<script lang="ts">
	import { Select as BitsSelect } from 'bits-ui';
	import { useKneadHost } from '../host/context.svelte.js';
	import { inDialogOf, useKneadPortal, useKneadScope } from '../internal/portal.svelte.js';
	import { observed, outcomeCaption } from '../internal/setting-outcome.js';
	import { fitsContent } from '../internal/card-height.js';
	import FieldFrame from './FieldFrame.svelte';
	import SettingStatus from './SettingStatus.svelte';

	let {
		label,
		labelledBy,
		options,
		outcome,
		onchange,
		id,
		description,
		error,
		hideLabel = false,
		required = false,
		disabled = false,
		readonly = false,
		describedBy,
		placeholder = 'Choose an option',
		class: className
	}: SelectProps = $props();
	const uid = $props.id();
	const port = useKneadHost();
	const portal = useKneadPortal();
	const scope = useKneadScope();
	let trigger = $state<HTMLButtonElement | null>(null);
	let open = $state(false);
	let inheritedDisabled = $state(false);
	let inDialog = $state(false);
	$effect(() => {
		const element = trigger;
		if (!element) return;
		// Track the actual ancestor chain, not a snapshot of its original fieldsets.
		// Direct child-list changes catch same-instance reparenting and the first-legend
		// exception without observing every descendant mutation in the document.
		const observer = new MutationObserver(update);
		function update() {
			const next = element!.matches(':disabled');
			if (next) open = false;
			inheritedDisabled = next;
			inDialog = inDialogOf(element);
			observer.disconnect();
			observer.observe(element!, { attributes: true, attributeFilter: ['disabled'] });
			for (let ancestor = element!.parentNode; ancestor; ancestor = ancestor.parentNode) {
				observer.observe(
					ancestor,
					ancestor instanceof Element
						? {
								childList: true,
								attributes: true,
								attributeFilter: ['disabled', 'data-dialog-content']
							}
						: { childList: true }
				);
			}
		}
		update();
		return () => observer.disconnect();
	});
	function closeOnEscape(element: HTMLElement) {
		const keydown = (event: KeyboardEvent) => {
			if (event.key === 'Escape' && getOpen()) {
				event.preventDefault();
				event.stopPropagation();
				setOpen(false);
				element.focus();
			}
		};
		element.addEventListener('keydown', keydown);
		return () => element.removeEventListener('keydown', keydown);
	}
	let value = $derived(observed(outcome));
	let pending = $derived(outcome.status === 'pending');
	let locked = $derived(
		disabled || inheritedDisabled || readonly || pending || value === undefined || !onchange
	);
	// Bits resolves closed typeahead labels against this data array. Passing
	// only enabled choices avoids a disabled duplicate intercepting a match.
	let items = $derived(
		options.filter((option) => !option.disabled).map((option) => ({ ...option }))
	);
	const format = (v: string) =>
		v === ''
			? 'No selection'
			: (options.find((option) => option.value === v)?.label ?? 'Unavailable option: ' + v);
	let selected = $derived(
		value === undefined ? 'No confirmed value' : value === '' ? placeholder : format(value)
	);
	let caption = $derived(outcomeCaption(outcome, format));
	let target = $derived.by(() => {
		void open;
		if (portal) return portal.target;
		if (!trigger) return null;
		const root = trigger.getRootNode();
		return root instanceof Document || root instanceof ShadowRoot
			? root.querySelector<HTMLElement>('[data-knead="portal"]')
			: null;
	});

	let floating = $derived(port.can('floatingPanels') && !!target?.isConnected && !inDialog);
	let collisionPadding = $derived({ top: 8, right: 8, bottom: 8 + port.bottomInset, left: 8 });
	let priorPlacement: boolean | undefined;
	let priorOptions: string | undefined;
	const choicesKey = $derived(
		JSON.stringify(options.map(({ value, label, disabled }) => [value, label, !!disabled]))
	);
	$effect.pre(() => {
		const next = floating;
		const unavailable = locked;
		const choices = choicesKey;
		// Bits tracks the highlighted DOM option. A material list change invalidates
		// that edit; close it before the keyed DOM can leave a dangling active ID.
		if (
			(priorPlacement !== undefined && next !== priorPlacement) ||
			(priorOptions !== undefined && choices !== priorOptions) ||
			unavailable
		)
			open = false;
		priorPlacement = next;
		priorOptions = choices;
	});
	const getValue = () => value ?? '';
	function request(next: string) {
		if (
			locked ||
			trigger?.matches(':disabled') ||
			next === value ||
			!options.some((o) => o.value === next && !o.disabled)
		)
			return;
		onchange?.(next);
	}
	const getOpen = () => open;
	function setOpen(next: boolean) {
		open = next && !locked && !trigger?.matches(':disabled');
	}
</script>

{#snippet choices(contentProps: Record<PropertyKey, unknown>, placement: 'inline' | 'floating')}
	<!-- One scrolling listbox: preserve Bits' viewport attachment and content ID/ARIA relationship. -->
	<BitsSelect.Viewport>
		{#snippet child({ props: viewportProps })}
			<div
				{...viewportProps}
				{...contentProps}
				{...placement === 'floating' ? scope?.attributes : {}}
				role="listbox"
				aria-label={label}
				aria-labelledby={labelledBy}
				class={['options', placement]}
				data-fits={fitsContent(port) ? '' : undefined}
				data-part="options"
			>
				{#each options as option (option.value)}
					<BitsSelect.Item value={option.value} label={option.label} disabled={option.disabled}>
						{#snippet child({ props, selected: chosen })}
							<div
								{...props}
								aria-disabled={option.disabled || undefined}
								onpointermove={(event) => {
									if (!option.disabled && typeof props.onpointermove === 'function')
										props.onpointermove(event);
								}}
								onpointerdown={(event) => {
									if (option.disabled) {
										event.preventDefault();
										return;
									}
									if (typeof props.onpointerdown === 'function') props.onpointerdown(event);
								}}
								onpointerup={(event) => {
									if (option.disabled) {
										event.preventDefault();
										return;
									}
									if (typeof props.onpointerup === 'function') props.onpointerup(event);
								}}
								class="option"
							>
								<span class="option-label">{option.label}</span>
								{#if chosen}<span aria-hidden="true">✓</span>{/if}
							</div>
						{/snippet}
					</BitsSelect.Item>
				{/each}
				{#if options.length === 0}<div
						role="option"
						aria-disabled="true"
						aria-selected="false"
						class="empty"
					>
						No options available
					</div>{/if}
			</div>
		{/snippet}
	</BitsSelect.Viewport>
{/snippet}
<div
	class={['setting-select', className]}
	data-outcome={outcome.status}
	data-placement={floating ? 'floating' : 'inline'}
>
	<FieldFrame
		{label}
		{labelledBy}
		{id}
		{description}
		{error}
		{hideLabel}
		{required}
		{disabled}
		describedBy={[describedBy, uid + '-outcome'].filter(Boolean).join(' ')}
		data-knead="select"
		variant="setting"
	>
		{#snippet children(field)}
			<div class="select-shell">
				<BitsSelect.Root
					type="single"
					{items}
					{disabled}
					{required}
					bind:value={getValue, request}
					bind:open={getOpen, setOpen}
				>
					<BitsSelect.Trigger id={field.id} bind:ref={trigger}>
						{#snippet child({ props })}
							<button
								{...props}
								type="button"
								class="trigger"
								{@attach closeOnEscape}
								role="combobox"
								aria-label={label}
								{...field.naming}
								aria-describedby={[field.describedBy, uid + '-selection'].filter(Boolean).join(' ')}
								aria-invalid={error ? true : undefined}
								aria-required={required || undefined}
								aria-disabled={locked || undefined}
								aria-busy={pending || undefined}
								onpointerdown={(event) => {
									if (floating && typeof props.onpointerdown === 'function')
										props.onpointerdown(event);
								}}
								onpointerup={(event) => {
									if (floating && typeof props.onpointerup === 'function') props.onpointerup(event);
								}}
								onclick={(event) => {
									if (floating || event.detail === 0) {
										if (typeof props.onclick === 'function') props.onclick(event);
										return;
									}
									if (
										locked ||
										event.currentTarget.matches(':disabled') ||
										event.button !== 0 ||
										event.ctrlKey
									)
										return;
									// Inline insertion can move a centered dialog during pointerdown.
									// Open after the completed click, so release cannot choose a newly inserted option.
									event.currentTarget.focus();
									setOpen(!getOpen());
								}}
							>
								<span id={uid + '-selection'} class="selected">{selected}</span><span
									class="chevron"
									aria-hidden="true"
								></span>
							</button>
						{/snippet}
					</BitsSelect.Trigger>
					{#if floating}
						<BitsSelect.Portal to={target ?? undefined} disabled={inDialog || !target}>
							<BitsSelect.Content
								side="bottom"
								align="start"
								sideOffset={6}
								{collisionPadding}
								preventScroll={false}
								style={scope?.style}
							>
								{#snippet child({ props, wrapperProps })}
									<div {...wrapperProps}>
										{@render choices(props, 'floating')}
									</div>
								{/snippet}
							</BitsSelect.Content>
						</BitsSelect.Portal>
					{:else}
						<BitsSelect.ContentStatic preventScroll={false}>
							{#snippet child({ props })}
								{@render choices(props, 'inline')}
							{/snippet}
						</BitsSelect.ContentStatic>
					{/if}
				</BitsSelect.Root>
			</div>
		{/snippet}
	</FieldFrame>
	<SettingStatus id={uid + '-outcome'} status={outcome.status} {caption} />
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.setting-select {
			display: grid;
			min-inline-size: 0;
			gap: var(--knead-space-1, 0.25rem);
			position: relative;
		}
		.setting-select :global([data-disabled='true'] .control) {
			opacity: 1;
		}
		.setting-select :global(.control) {
			padding-inline: 0;
			align-items: stretch;
		}
		.select-shell {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			flex: 1 1 auto;
			min-inline-size: 0;
		}
		.trigger {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			inline-size: 100%;
			min-block-size: var(--knead-control-size, 2.75rem);
			padding: var(--knead-space-2, 0.5rem) var(--knead-space-3, 0.75rem);
			border: 0;
			outline: none;
			border-radius: inherit;
			background: transparent;
			color: inherit;
			font: inherit;
			font-size: max(1rem, var(--knead-type-body-size, 1rem));
			text-align: start;
			cursor: pointer;
		}
		.trigger[aria-disabled='true'],
		.trigger:disabled {
			cursor: not-allowed;
		}
		.selected,
		.option-label {
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		.chevron {
			inline-size: 0.5rem;
			block-size: 0.5rem;
			border-inline-end: 2px solid currentColor;
			border-block-end: 2px solid currentColor;
			transform: rotate(45deg);
			margin-block-start: -0.25rem;
			flex: none;
		}
		.options {
			box-sizing: border-box;
			padding: var(--knead-space-2, 0.5rem);
			border: 1px solid var(--knead-border, #d2cbc0);
			border-radius: var(--knead-radius-md, 1rem);
			background: var(--knead-surface-raised, #fff);
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, inherit);
			font-size: max(1rem, var(--knead-type-body-size, 1rem));
			overflow-y: auto;
			overscroll-behavior: contain;
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		.options.floating {
			z-index: var(--knead-layer-select, 140);
			inline-size: max-content;
			max-inline-size: min(24rem, var(--bits-select-content-available-width, calc(100vw - 16px)));
			max-block-size: min(20rem, var(--bits-select-content-available-height, 50vh));
			background: var(--knead-elevation-floating-surface, #fffefa);
			box-shadow: var(--knead-elevation-floating, 0 12px 32px #0000002e);
		}
		.options.inline {
			max-block-size: min(20rem, 60vh);
			margin: 0 var(--knead-space-2, 0.5rem) var(--knead-space-2, 0.5rem);
		}
		/* The frame grows with the list, so a share of its height would only be a share of itself. */
		.options.inline[data-fits] {
			max-block-size: 20rem;
		}
		.option {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			min-block-size: var(--knead-control-size, 2.75rem);
			padding: var(--knead-space-2, 0.5rem);
			box-sizing: border-box;
			border: 1px solid transparent;
			border-radius: var(--knead-radius-element, 0.75rem);
			cursor: pointer;
		}
		.option[data-highlighted] {
			outline: 2px solid var(--knead-focus, #805229);
			outline-offset: -2px;
			background: var(--knead-surface-muted, #e9e4dc);
		}
		.option[aria-selected='true'] {
			border-color: var(--knead-text-secondary, #696158);
			font-weight: 650;
		}
		.option[data-disabled] {
			cursor: not-allowed;
			color: var(--knead-text-secondary, #696158);
		}
		.empty {
			margin: 0;
			padding: var(--knead-space-2, 0.5rem);
		}
		@media (pointer: coarse) {
			.trigger,
			.option {
				min-block-size: 44px;
			}
		}
		@media (forced-colors: active) {
			.options,
			.option[aria-selected='true'] {
				border-color: ButtonText;
			}
			.option[data-highlighted] {
				outline-color: Highlight;
			}
		}
	}
</style>
