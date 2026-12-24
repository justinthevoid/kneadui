<script module lang="ts">
	import type { ActivityRecord, ActivityProgress } from '../internal/activity.js';
	export type { ActivityRecord, ActivityProgress };
	export interface LiveActivityProps {
		/** Immutable adapter snapshots, uniquely identified and ordered by startedAt. */
		records: readonly ActivityRecord[];
		/** Name of the summary/details control. */
		label?: string;
		/** Force the in-flow row even in a fullscreen host. */
		inline?: boolean;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { useKneadHost } from '../host/context.svelte.js';
	import { useKneadPortal } from '../internal/portal.svelte.js';
	import {
		ActivityPresentation,
		activityState,
		observeActivity,
		orderedActivities,
		type ActivityAnnouncement,
		type ActivityPresentationSnapshot
	} from '../internal/activity.js';
	import { fitsContent } from '../internal/card-height.js';
	import ActivityRing from '../internal/ActivityRing.svelte';
	import Popover from './Popover.svelte';
	import Meter from './Meter.svelte';
	import Button from './Button.svelte';

	let { records, label = 'Live activity', inline = false }: LiveActivityProps = $props();
	const port = useKneadHost();
	const portal = useKneadPortal();
	const uid = $props.id();
	let origin: HTMLDivElement | undefined = $state();
	let targetReady = $state(false);
	let open = $state(false);
	let inlineTrigger: HTMLButtonElement | undefined = $state();
	let focusReturn: HTMLSpanElement | undefined = $state();

	let popoverRoot: HTMLElement | null = $state(null);
	let hidden = $state.raw<ReadonlySet<string>>(new Set());
	let announcements = $state.raw<readonly ActivityAnnouncement[]>([]);
	let linkErrors = $state.raw<ReadonlyMap<string, { url: string; message: string }>>(new Map());
	// Identity of the most recent request for each operation. A late response
	// cannot replace a newer response, even when the URL is unchanged.
	const linkRequests = new Map<string, { readonly url: string }>();
	const items = $derived(orderedActivities(records).filter((item) => !hidden.has(item.id)));
	const first = $derived(items[0]);
	const second = $derived(items[1]);
	const floating = $derived(
		!inline && port.displayMode !== 'inline' && port.can('floatingPanels') && targetReady
	);
	const formatter = $derived(new Intl.NumberFormat(port.locale, { maximumFractionDigits: 2 }));
	const countFormatter = $derived(
		new Intl.NumberFormat(port.locale, { maximumSignificantDigits: 21 })
	);
	let previousOutside: HTMLElement | SVGElement | null = null;
	let lastOwnedFocus: Element | null = null;
	let restoreOnChange = false;
	let lastPlacement: boolean | undefined;
	let lastVisible = false;

	function show(snapshot: ActivityPresentationSnapshot) {
		hidden = snapshot.hidden;
		announcements = snapshot.announcements;
	}
	const presentation = new ActivityPresentation(show);

	$effect(() => {
		const snapshots = records;
		untrack(() => {
			show(presentation.sync(snapshots));
			const urls = new Map(snapshots.map((record) => [record.id, record.link?.url]));
			linkErrors = new Map([...linkErrors].filter(([id, error]) => urls.get(id) === error.url));
			for (const [id, request] of linkRequests)
				if (urls.get(id) !== request.url) linkRequests.delete(id);
		});
	});
	$effect(() => () => {
		presentation.dispose();
		linkRequests.clear();
	});

	$effect(() => {
		const target = portal?.target;
		const anchor = origin;
		if (!anchor) return;
		const measure = () => {
			targetReady = Boolean(
				target?.isConnected && !anchor.closest('dialog, [role="dialog"][aria-modal="true"]')
			);
		};
		measure();
		const observer = new MutationObserver(measure);
		observer.observe(anchor.getRootNode(), {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['role', 'aria-modal']
		});
		return () => observer.disconnect();
	});

	function progressText(record: ActivityRecord) {
		const observed = observeActivity(record.progress);
		if (!observed) return 'Progress unknown';
		if (observed.count)
			return (
				countFormatter.format(observed.count.done) +
				' of ' +
				countFormatter.format(observed.count.total)
			);
		// Floor instead of rounding an unfinished observation up to 100%.
		return (
			formatter.format(
				observed.percent === 100 ? 100 : Math.min(99.99, Math.floor(observed.percent * 100) / 100)
			) + '%'
		);
	}

	/** What the pill adds to who and what: nothing while plain progress already says it. */
	function said(record: ActivityRecord) {
		return record.outcome.status === 'pending' && observeActivity(record.progress)?.percent !== 100
			? undefined
			: activityState(record);
	}

	function summaryName(record: ActivityRecord) {
		return [
			label,
			record.who,
			record.what,
			activityState(record),
			record.outcome.status === 'confirmed' ? '' : progressText(record),
			items.length > 1 ? 'and ' + (items.length - 1) + ' more' : ''
		]
			.filter(Boolean)
			.join('. ');
	}

	function trigger(): HTMLElement | null | undefined {
		return floating
			? popoverRoot?.querySelector<HTMLElement>('[data-knead="button"]')
			: inlineTrigger;
	}

	function rememberFocus(event: FocusEvent) {
		const from = event.relatedTarget;
		if (
			(from instanceof HTMLElement || from instanceof SVGElement) &&
			from !== origin?.ownerDocument.body &&
			from !== origin?.ownerDocument.documentElement &&
			!ownsElement(from)
		)
			previousOutside = from;
	}
	// A removed portal can drop focus before its mutation observer runs.
	// Remember the actual owned node, clearing it when another control claims
	// focus. A detached node plus body focus is distinct from an outside edit.
	$effect(() => {
		const anchor = origin;
		if (!anchor) return;
		const document = anchor.ownerDocument;
		const capture = (event: FocusEvent) => {
			const focused = event.composedPath()[0];
			if (!(focused instanceof Element)) return;
			if (ownsElement(focused)) lastOwnedFocus = focused;
			else if (
				(focused !== document.body && focused !== document.documentElement) ||
				lastOwnedFocus?.isConnected
			)
				lastOwnedFocus = null;
		};
		document.addEventListener('focusin', capture, true);
		return () => {
			document.removeEventListener('focusin', capture, true);
			lastOwnedFocus = null;
		};
	});

	function activeElement(): Element | null {
		if (!origin) return null;
		const root = origin.getRootNode() as Document | ShadowRoot;
		let active = root.activeElement ?? origin.ownerDocument.activeElement;
		while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
		return active;
	}

	function ownsElement(active: Element | null): boolean {
		if (!active) return false;
		const selector = '[data-activity-owner="' + uid + '"]';
		return Boolean(
			origin?.contains(active) ||
			active.closest(selector) ||
			active.closest('[data-part="content"]')?.querySelector(selector)
		);
	}

	function outsideFocus(): boolean {
		const active = activeElement();
		return Boolean(
			active &&
			active !== origin?.ownerDocument.body &&
			active !== origin?.ownerDocument.documentElement &&
			!ownsElement(active)
		);
	}

	// Capture focus before removing a terminal summary or changing host placement.
	$effect.pre(() => {
		const nextPlacement = floating;
		const current = items;
		const visible = current.length > 0;
		const linkAvailable = port.can('openLink');
		untrack(() => {
			const active = activeElement();
			// A newly visible operation replaces the idle keyboard return point.
			if (!lastVisible && visible && active && active === focusReturn) restoreOnChange = true;
			const focusedRow = active?.closest<HTMLElement>('[data-part="activity-row"]');
			const focusedRecord = current.find((record) => record.id === focusedRow?.dataset.activityId);
			const removedFocusedRow = ownsElement(active) && focusedRow && !focusedRecord;
			const removedFocusedLink =
				ownsElement(active) &&
				active?.closest('[data-part="activity-link"]') &&
				(!focusedRecord?.link || !linkAvailable);
			const lostPortalFocus =
				lastOwnedFocus &&
				!lastOwnedFocus.isConnected &&
				(!active ||
					active === origin?.ownerDocument.body ||
					active === origin?.ownerDocument.documentElement);
			if (removedFocusedRow || removedFocusedLink) {
				restoreOnChange = true;
				// A floating Popover traps focus; close it before restoring its trigger.
				if (nextPlacement) open = false;
			}
			if (
				(lastPlacement !== undefined && lastPlacement !== nextPlacement) ||
				(lastVisible && !visible)
			) {
				if (ownsElement(active) || lostPortalFocus) restoreOnChange = true;
				open = false;
			}
		});
		lastPlacement = nextPlacement;
		lastVisible = visible;
	});

	$effect(() => {
		void floating;
		void port.can('openLink');
		const visible = items.length > 0;
		if (!restoreOnChange) return;
		restoreOnChange = false;
		void tick().then(() => {
			// Do not steal focus from an external control the caller has deliberately focused.
			if (outsideFocus()) return;
			if (visible) {
				trigger()?.focus();
				return;
			}
			// A prior control may have been removed or disabled. Try the actual
			// focus target, not just its connection; otherwise leave a named,
			// temporary return point in the original tab order.
			if (previousOutside?.isConnected) {
				previousOutside.focus();
				if (activeElement() === previousOutside || outsideFocus()) return;
			}
			const ancestor = origin?.parentElement?.closest<HTMLElement>('[tabindex]');
			if (ancestor) {
				ancestor.focus();
				if (activeElement() === ancestor || outsideFocus()) return;
			}
			focusReturn?.focus();
		});
	});

	function escapeWithin(element: HTMLElement) {
		const onKey = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || !open) return;
			event.preventDefault();
			event.stopPropagation();
			closeInline();
		};
		element.addEventListener('keydown', onKey);
		return () => element.removeEventListener('keydown', onKey);
	}

	function closeInline() {
		open = false;
		inlineTrigger?.focus();
	}

	async function openLink(record: ActivityRecord) {
		if (!record.link || !port.can('openLink')) return;
		const request = { url: record.link.url };
		linkRequests.set(record.id, request);
		const result = await port.openLink(request.url);
		if (linkRequests.get(record.id) !== request) return;
		linkRequests.delete(record.id);
		if (
			!port.can('openLink') ||
			!records.some((item) => item.id === record.id && item.link?.url === request.url)
		)
			return;
		const next = new Map(linkErrors);
		if (result.ok) next.delete(record.id);
		else
			next.set(record.id, {
				url: record.link.url,
				message: result.message ?? 'Unable to open link'
			});
		linkErrors = next;
	}
</script>

{#snippet summary(record: ActivityRecord)}
	{@const note = said(record)}
	{@const measured = observeActivity(record.progress) !== undefined}
	<span class="islands">
		<span
			class="pill"
			data-part="activity-primary"
			data-activity-id={record.id}
			data-state={record.outcome.status}
		>
			<!-- The whole sentence, for a screen reader; what follows is drawn. -->
			<span class="sr-only">{summaryName(record)}</span>
			{#key record.id}<ActivityRing
					status={record.outcome.status}
					percent={observeActivity(record.progress)?.percent}
				/>{/key}
			<span class="words" class:noted={note} aria-hidden="true">
				<strong class="who">{record.who}</strong>
				<!-- The phone drops what a count already stands for; without one it stays. -->
				<span class="what" class:spare={note || measured} data-part="activity-what"
					>{record.what}</span
				>
				{#if note}<span class="state" data-part="activity-state">{note}</span>{/if}
			</span>
			{#if record.outcome.status === 'pending' && measured}<span
					class="count"
					data-part="activity-count"
					aria-hidden="true">{progressText(record)}</span
				>{/if}
		</span>
		{#if second}
			<span
				class="secondary"
				aria-hidden="true"
				data-part="activity-secondary"
				data-activity-id={items.length === 2 ? second.id : undefined}
			>
				{#if items.length === 2}
					{#key second.id}<ActivityRing
							status={second.outcome.status}
							percent={observeActivity(second.progress)?.percent}
						/>{/key}
				{:else}<strong>+{items.length - 1}</strong>{/if}
			</span>
		{/if}
	</span>
{/snippet}

{#snippet details()}
	<div
		class="details"
		data-part="activity-details"
		data-activity-owner={uid}
		onfocusin={rememberFocus}
	>
		<ul aria-label="Operations">
			{#each items as record (record.id)}
				<li
					data-part="activity-row"
					data-activity-id={record.id}
					data-state={record.outcome.status}
				>
					<strong>{record.who} · {record.what}</strong>
					<span class="detail-line">
						<span>{activityState(record)}</span>
						{#if record.outcome.status !== 'confirmed' || observeActivity(record.progress)}
							<!-- The meter below speaks it. -->
							<span class="detail-count" aria-hidden="true">{progressText(record)}</span>
						{/if}
					</span>
					{#if record.outcome.status === 'failed'}<p class="reason">{record.outcome.reason}</p>{/if}
					{#if record.outcome.status !== 'confirmed' || observeActivity(record.progress)}
						<Meter
							kind="progress"
							label={record.who + ' · ' + record.what + ' progress'}
							value={observeActivity(record.progress)?.percent}
							min={0}
							max={100}
							size="sm"
							hideLabel
							valueText={progressText(record)}
						/>
					{/if}
					{#if record.estimate && record.outcome.status === 'pending'}<span class="estimate"
							>{record.estimate}</span
						>{/if}
					{#if record.link}
						<Button
							variant="ghost"
							size="sm"
							data-part="activity-link"
							disabled={!port.can('openLink')}
							onclick={() => void openLink(record)}>{record.link.label ?? 'Open operation'}</Button
						>
						{#if linkErrors.get(record.id)?.url === record.link.url}<span role="status"
								>{linkErrors.get(record.id)?.message}</span
							>{/if}
					{/if}
				</li>
			{/each}
		</ul>
	</div>
{/snippet}

<div
	class={['activity', !first && 'empty', !floating && 'inline']}
	data-fits={fitsContent(port) ? '' : undefined}
	bind:this={origin}
	data-knead="live-activity"
	data-placement={floating ? 'floating' : 'inline'}
	data-state={first ? 'visible' : 'empty'}
	onfocusin={rememberFocus}
>
	<div
		class="sr-only"
		role="status"
		aria-live="polite"
		aria-atomic="false"
		aria-relevant="additions text"
		data-part="activity-announcements"
	>
		{#each announcements as entry (entry.id)}<span aria-atomic="true">{entry.text}</span>{/each}
	</div>
	{#if first}
		{#if floating}
			<Popover
				bind:ref={popoverRoot}
				bind:open
				title="Running operations"
				{label}
				class="activity-popover"
				variant="ghost"
				align="center"
			>
				{#snippet trigger()}{@render summary(first!)}{/snippet}
				{@render details()}
			</Popover>
		{:else}
			<button
				class="inline-trigger"
				type="button"
				bind:this={inlineTrigger}
				aria-expanded={open}
				aria-controls={uid + '-details'}
				onclick={() => (open = !open)}
				onkeydown={(event) => {
					if (event.key === 'Escape' && open) {
						event.stopPropagation();
						closeInline();
					}
				}}
			>
				{@render summary(first)}
			</button>
			{#if open}
				<section id={uid + '-details'} aria-label="Running operations" {@attach escapeWithin}>
					{@render details()}
					<Button variant="ghost" size="sm" onclick={closeInline}>Close</Button>
				</section>
			{/if}
		{/if}
	{:else}
		<!-- No tab stop or reserved slot while idle. If the last focused activity
		     disappears without a return control, this becomes visible on focus
		     and Tab continues in the original reading order. -->
		<span class="focus-return" tabindex="-1" bind:this={focusReturn}>No active operations</span>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.activity {
			min-inline-size: 0;
			max-inline-size: 100%;
			position: relative;
			container-type: inline-size;
		}
		.activity.empty {
			display: contents;
		}
		.focus-return:focus {
			display: inline-block;
			padding: var(--knead-space-2);
			color: var(--knead-text);
			outline: 2px solid var(--knead-focus);
			outline-offset: 2px;
			border-radius: var(--knead-radius-container);
		}
		.focus-return:not(:focus),
		.sr-only {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.islands {
			display: inline-flex;
			align-items: center;
			gap: var(--knead-space-2);
			min-inline-size: 0;
			max-inline-size: 100%;
		}
		.pill,
		.secondary {
			box-sizing: border-box;
			display: flex;
			align-items: center;
			gap: var(--knead-space-2);
			background: var(--knead-island-surface);
			color: var(--knead-island-text);
			border-radius: var(--knead-radius-full);
			min-inline-size: 0;
		}
		.pill {
			min-block-size: 54px;
			padding: var(--knead-space-2) var(--knead-space-3);
		}
		.secondary {
			inline-size: 54px;
			block-size: 54px;
			justify-content: center;
			flex: none;
		}
		/* Two lines: who, then what. A state worth saying takes the second, and what moves up. */
		.words {
			display: grid;
			gap: 2px 0.5em;
			flex: 0 1 auto;
			min-inline-size: 0;
			text-align: start;
			font-size: var(--knead-type-meta-size);
			line-height: 1.2;
		}
		.words.noted {
			grid-template-columns: fit-content(60%) minmax(0, auto);
		}
		.who,
		.what,
		.state {
			min-inline-size: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.who {
			font-weight: 700;
		}
		.what {
			color: var(--knead-island-text-secondary);
			font-weight: var(--knead-type-meta-weight, 450);
		}
		.state {
			grid-column: 1 / -1;
			font-size: var(--knead-type-meta-size);
			font-weight: 500;
		}
		/* A number is never shortened: the words give way first. */
		.count {
			flex: none;
			max-inline-size: 60%;
			color: var(--knead-island-accent);
			font-size: var(--knead-type-meta-size);
			font-variant-numeric: tabular-nums;
			font-weight: 650;
			line-height: 1.2;
			overflow-wrap: anywhere;
		}
		.activity:not(.inline) {
			display: flex;
			justify-content: center;
		}
		.activity.empty:not(.inline) {
			display: contents;
		}
		.inline-trigger {
			display: flex;
			align-items: center;
			inline-size: 100%;
			border: 0;
			padding: 0;
			background: none;
			color: inherit;
			font: inherit;
			text-align: start;
			cursor: pointer;
			border-radius: var(--knead-radius-container);
		}
		.inline-trigger .islands {
			inline-size: 100%;
		}
		.inline-trigger .pill {
			border-radius: var(--knead-radius-container);
			flex: 1;
		}
		.inline-trigger:focus-visible {
			outline: 2px solid var(--knead-focus);
			outline-offset: 3px;
		}
		.activity :global(.activity-popover) {
			min-inline-size: 0;
			max-inline-size: 100%;
		}
		.activity :global(.activity-popover > [data-knead='button']) {
			max-inline-size: 100%;
		}
		.activity :global(.activity-popover > [data-knead='button'] > [data-knead='press-visual']) {
			padding: 0;
			border: 0;
			background: none;
			box-shadow: none;
			min-inline-size: 0;
		}
		.details {
			min-inline-size: 0;
			max-inline-size: 100%;
			color: var(--knead-text);
			overflow-wrap: anywhere;
		}
		/* Bound this specific Popover's existing grid to Bits' collision-aware available height.
		   The body can scroll independently of the title and Close, with an outer overflow
		   fallback in an exceptionally short viewport. Other Popovers remain untouched. */
		:global([data-part='content']:has(> .body > [data-part='activity-details'])) {
			box-sizing: border-box;
			max-block-size: var(--bits-popover-content-available-height, 100dvh);
			grid-template-rows: auto minmax(2.5rem, 1fr) auto;
			overflow: auto;
		}
		:global([data-part='content']:has(> .body > [data-part='activity-details']) > .body) {
			min-block-size: 0;
			overflow: auto;
			overscroll-behavior: contain;
		}
		.inline .details {
			max-block-size: min(24rem, 50dvh);
			overflow: auto;
			overscroll-behavior: contain;
		}
		/* The frame grows with the details, so half of its height would only be half of itself. */
		.inline[data-fits] .details {
			max-block-size: 24rem;
		}
		/* Measured progress must never visually exceed a lower replacement observation. */
		.details :global([data-knead='meter'] .fill) {
			transition: none;
		}
		/* The row says who, what and how far, so the meter's own words are only for its name. */
		.details :global([data-knead='meter'] > .header) {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.details ul {
			display: grid;
			gap: var(--knead-space-2);
			padding: 0;
			margin: 0;
			list-style: none;
		}
		.details li {
			position: relative;
			display: grid;
			gap: var(--knead-space-1);
			min-inline-size: 0;
			border-block-end: 1px solid var(--knead-border);
			padding-block: var(--knead-space-2);
		}
		.details li:last-child {
			border-block-end: 0;
		}
		.detail-line {
			display: flex;
			flex-wrap: wrap;
			justify-content: space-between;
			gap: 0 var(--knead-space-3, 0.75rem);
		}
		.detail-count {
			color: var(--knead-text-secondary);
			font-variant-numeric: tabular-nums;
		}
		.detail-line,
		.estimate,
		.reason {
			font-size: var(--knead-type-meta-size);
		}
		.reason {
			margin: 0;
		}
		.inline section {
			padding: var(--knead-space-2);
			background-color: var(--knead-elevation-raised-surface, Canvas);
			color: var(--knead-text, CanvasText);
			border: 1px solid var(--knead-border);
			border-radius: var(--knead-radius-container);
		}
		/* The phone, by the theme's own measure: a narrow place on a wide screen keeps every word. */
		@media (max-width: 40rem) {
			.secondary {
				inline-size: 44px;
				block-size: 44px;
			}
			.pill {
				min-block-size: 44px;
			}
			.what.spare {
				display: none;
			}
		}
		@media (forced-colors: active) {
			.pill,
			.secondary {
				border: 1px solid CanvasText;
				background: Canvas;
				color: CanvasText;
			}
			.what,
			.count {
				color: CanvasText;
			}
		}
	}
</style>
