<script lang="ts" module>
	export interface TabItem {
		/** Stable identity reported on change and used for element ids. */
		id: string;
		label: string;
		disabled?: boolean;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { Tabs as BitsTabs } from 'bits-ui';
	import { nextRovingIndex } from '../internal/roving.js';

	interface Props {
		/** Accessible name for the tab list. */
		label: string;
		tabs: readonly TabItem[];
		/** Selected tab id. Defaults to the first enabled tab. */
		value?: string;
		onchange?: (id: string) => void;
		/** automatic selects on arrow focus; manual waits for Enter or Space. */
		activation?: 'automatic' | 'manual';
		variant?: 'pill' | 'line';
		/** Renders the selected tab's panel. Only the selected panel is mounted, and any in `keep`. */
		panel: Snippet<[TabItem]>;
		/** Optional per-tab content, such as an icon or count beside the label. */
		tab?: Snippet<[TabItem, boolean]>;
		/**
		 * Ids of tabs whose panel stays in the page, hidden, while another is selected: for a view
		 * that would lose what the reader did in it, or start over.
		 */
		keep?: readonly string[];
		class?: string;
	}

	let {
		label,
		tabs,
		value = $bindable(),
		onchange,
		activation = 'automatic',
		variant = 'pill',
		panel,
		tab,
		keep = [],
		class: className
	}: Props = $props();
	const uid = $props.id();

	let focusedId = $state<string | undefined>();

	let selected = $derived(
		tabs.find((item) => item.id === value && !item.disabled) ?? tabs.find((item) => !item.disabled)
	);
	// The roving tab stop follows keyboard focus inside the list, otherwise the selection.
	let stopId = $derived(
		tabs.some((item) => item.id === focusedId && !item.disabled) ? focusedId : selected?.id
	);

	// Index-based ids stay valid whatever characters a caller's tab id contains.
	const bitsValue = (id: string) => 'tab:' + id;
	const position = (id: string) => tabs.findIndex((item) => item.id === id);
	const tabId = (id: string) => `${uid}-tab-${position(id)}`;
	const panelId = (id: string) => `${uid}-panel-${position(id)}`;

	function activate(id: string) {
		if (id === selected?.id || !tabs.some((item) => item.id === id && !item.disabled)) return;
		value = id;
		onchange?.(id);
	}

	// A scroll box clips the selected pill's shadow on every side, so the list is one only while its
	// tabs don't fit. Until this has run, or without scripts, it scrolls.
	let fits = $state(false);
	const measureFit: Attachment<HTMLElement> = (list) => {
		void tabs;
		const sizes = new ResizeObserver(() => (fits = list.scrollWidth <= list.clientWidth));
		sizes.observe(list);
		for (const child of list.children) sizes.observe(child);
		return () => sizes.disconnect();
	};

	// Preserve Knead's existing contract: ordinary or programmatic focus moves the
	// roving stop without choosing a tab. Only navigation keys select automatically.
	function keydown(event: KeyboardEvent, item: TabItem, delegate: unknown) {
		const list = (event.currentTarget as HTMLElement).closest('[role="tablist"]');
		const rtl = !!list && getComputedStyle(list).direction === 'rtl';
		const next = nextRovingIndex(
			event.key,
			position(item.id),
			tabs.map((tab) => !!tab.disabled),
			{ rtl }
		);
		if (next < 0) {
			if (typeof delegate === 'function') delegate(event);
			return;
		}
		event.preventDefault();
		const target = tabs[next];
		focusedId = target.id;
		list?.querySelector<HTMLElement>('#' + CSS.escape(tabId(target.id)))?.focus();
		if (activation === 'automatic') activate(target.id);
	}
</script>

<BitsTabs.Root
	bind:value={() => (selected ? bitsValue(selected.id) : ''), (next) => activate(next.slice(4))}
	activationMode="manual"
>
	{#snippet child({ props })}
		<div {...props} class={['knead-tabs', className]} data-knead="tabs" data-variant={variant}>
			<BitsTabs.List>
				{#snippet child({ props: listProps })}
					<div
						{...listProps}
						class="list"
						role="tablist"
						aria-label={label}
						data-fits={fits ? '' : undefined}
						{@attach measureFit}
						onfocusin={(event) => {
							focusedId =
								(event.target as HTMLElement)
									.closest('[role="tab"]')
									?.getAttribute('data-knead-tab-id') ?? undefined;
						}}
						onfocusout={(event) => {
							if (!event.currentTarget.contains(event.relatedTarget as Node | null))
								focusedId = undefined;
						}}
					>
						{#each tabs as item (item.id)}
							{@const isSelected = item.id === selected?.id}
							<BitsTabs.Trigger
								value={bitsValue(item.id)}
								disabled={item.disabled}
								id={tabId(item.id)}
							>
								{#snippet child({ props: triggerProps })}
									<button
										{...triggerProps}
										class="tab"
										data-knead-tab-id={item.id}
										aria-controls={panelId(item.id)}
										tabindex={item.id === stopId ? 0 : -1}
										onkeydown={(event) => keydown(event, item, triggerProps.onkeydown)}
									>
										<span class="visual">
											{#if tab}{@render tab(item, isSelected)}{:else}{item.label}{/if}
										</span>
									</button>
								{/snippet}
							</BitsTabs.Trigger>
						{/each}
					</div>
				{/snippet}
			</BitsTabs.List>
			{#each tabs as item (item.id)}
				<BitsTabs.Content value={bitsValue(item.id)} id={panelId(item.id)}>
					{#snippet child({ props: contentProps })}
						<div {...contentProps} class="panel" aria-labelledby={tabId(item.id)}>
							{#if item.id === selected?.id || keep.includes(item.id)}{@render panel(item)}{/if}
						</div>
					{/snippet}
				</BitsTabs.Content>
			{/each}
		</div>
	{/snippet}
</BitsTabs.Root>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-tabs {
			display: grid;
			gap: var(--knead-space-4, 1rem);
			min-inline-size: 0;
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, inherit);
		}
		.list {
			display: flex;
			gap: var(--knead-space-1, 0.25rem);
			min-inline-size: 0;
			overflow-x: auto;
			scrollbar-width: thin;
		}
		/* While it scrolls, room for the shadow under the pill, taken from the gap below the list. */
		[data-variant='pill'] .list:not([data-fits]) {
			padding-block-end: var(--knead-space-3, 0.75rem);
			margin-block-end: calc(-1 * var(--knead-space-3, 0.75rem));
		}
		[data-variant='pill'] .list[data-fits] {
			overflow-x: visible;
		}
		.tab {
			display: inline-flex;
			flex: none;
			align-items: stretch;
			min-block-size: var(--knead-control-size, 2.75rem);
			padding: 0;
			border: 0;
			border-radius: var(--knead-radius-pill, 999px);
			background: transparent;
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			font: inherit;
			font-size: var(--knead-type-meta-size, 0.875rem);
			font-weight: 600;
			line-height: 1.3;
			cursor: pointer;
			touch-action: manipulation;
		}
		.visual {
			display: inline-flex;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			padding: var(--knead-space-2, 0.5rem) var(--knead-space-4, 1rem);
			border: 1px solid transparent;
			border-radius: inherit;
			white-space: nowrap;
			transition:
				background-color var(--knead-duration-fast, 120ms) var(--knead-ease, ease),
				color var(--knead-duration-fast, 120ms) var(--knead-ease, ease),
				transform var(--knead-duration-fast, 120ms) var(--knead-ease, ease);
		}
		.tab[aria-selected='true'] {
			color: var(--knead-text, #292620);
			font-weight: 700;
		}
		[data-variant='pill'] .tab[aria-selected='true'] .visual {
			border-color: var(--knead-border, #d2cbc0);
			background: var(--knead-surface-raised, #fff);
			box-shadow: var(--knead-elevation-resting, none);
		}
		[data-variant='line'] .list {
			gap: var(--knead-space-2, 0.5rem);
			border-block-end: 1px solid var(--knead-border, #d2cbc0);
		}
		[data-variant='line'] .tab {
			border-radius: var(--knead-radius-sm, 0.625rem) var(--knead-radius-sm, 0.625rem) 0 0;
		}
		[data-variant='line'] .visual {
			padding-inline: var(--knead-space-2, 0.5rem);
			border-width: 0 0 3px;
			border-radius: 0;
		}
		[data-variant='line'] .tab[aria-selected='true'] .visual {
			border-block-end-color: var(--knead-accent, #684936);
		}
		.tab:active:not(:disabled) .visual {
			transform: scale(var(--knead-press-scale, 0.96));
		}
		.tab:focus-visible {
			outline: 3px solid var(--knead-focus, #805229);
			outline-offset: -3px;
		}
		.tab:disabled {
			cursor: not-allowed;
			opacity: 0.45;
		}
		.panel {
			min-inline-size: 0;
			border-radius: var(--knead-radius-sm, 0.625rem);
		}
		/* Consumers may set display:flex/grid on every tabpanel, including our hidden shells.
		   Preserve the selected-only layout contract even against unlayered application styles. */
		.panel[hidden] {
			display: none !important;
		}
		.panel:focus-visible {
			outline: 3px solid var(--knead-focus, #805229);
			outline-offset: 3px;
		}
		@media (hover: hover) {
			.tab:hover:not(:disabled, [aria-selected='true']) {
				color: var(--knead-text, #292620);
			}
			.tab:hover:not(:disabled, [aria-selected='true']) .visual {
				background: var(--knead-surface-muted, #e9e4dc);
			}
		}
		@media (prefers-reduced-motion: reduce) {
			.visual {
				transition: none;
			}
			.tab:active .visual {
				transform: none;
			}
		}
		@media (forced-colors: active) {
			.tab[aria-selected='true'] .visual {
				border: 2px solid Highlight;
			}
			.tab:disabled {
				color: GrayText;
				opacity: 1;
			}
		}
	}
</style>
