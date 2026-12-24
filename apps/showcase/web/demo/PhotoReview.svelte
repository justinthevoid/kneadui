<script lang="ts">
	// A whole review on fixture data, from the built packages: the app part of the ReviewDesk
	// template. It owns the answers, the order, the save and the keys, and tells the template.
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { Button, MetadataList, RadioGroup, TextArea, Tooltip } from '@kneadui/core';
	import {
		ReviewDesk,
		type ReviewDeskProps,
		type ReviewPhase,
		type ReviewSave,
		type ReviewView
	} from '@kneadui/core/templates';
	import Columns from '@lucide/svelte/icons/columns-2';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import Landscape from './Landscape.svelte';
	import {
		filters,
		groupsFor,
		library,
		pictures,
		places,
		questions,
		shortcuts,
		startingAnswers,
		type Answers,
		type Question
	} from './review';

	let {
		height,
		start = 'item',
		phase = 'ready',
		saves = 'soon',
		lookOnly = false,
		title,
		actions,
		options = {},
		onheard
	}: {
		height?: ReviewDeskProps['height'];
		start?: ReviewView;
		phase?: ReviewPhase;
		/** `soon` confirms by itself after a moment; `held` waits for `settle`. */
		saves?: 'soon' | 'held';
		/** A collection that asks nothing. */
		lookOnly?: boolean;
		title?: string;
		actions?: Snippet;
		/** More of the template's own options, over the ones set here. */
		options?: Partial<ReviewDeskProps>;
		/** Hears what the template or a key asked for. */
		onheard?: (what: string) => void;
	} = $props();

	let view = $state(untrack(() => start));
	let place = $state('inbox');
	let filter = $state('all');
	let selecting = $state(false);
	let selected = $state<string[]>([]);
	let noticed = $state(false);
	let index = $state(3);
	let answers = $state<Record<string, Answers>>({ ...startingAnswers });
	let past = $state<{ picture: string; answers: Answers }[]>([]);
	let outcome = $state<ReviewSave['state']>();
	let note = $state('');
	let keysOn = $state(true);
	let retried = $state(false);

	const picture = $derived(pictures[index]);
	const given = $derived(answers[picture.id] ?? {});
	const count = $derived(Object.keys(given).length);
	const items = $derived(
		pictures.map((item) => ({
			...item,
			done: Object.keys(answers[item.id] ?? {}).length === questions.length
		}))
	);
	const shownPhase = $derived(retried ? 'ready' : phase);
	const progress = $derived<ReviewSave>(
		outcome ? { state: outcome } : { label: `${count} of ${questions.length} answered` }
	);
	const titles = $derived<Record<ReviewView, string>>({
		list: place === 'inbox' ? 'Inbox' : 'Library',
		item: title ?? `Picture ${index + 1} of ${pictures.length}`,
		gallery: title ?? `Picture ${index + 1} of ${pictures.length}`,
		finished: 'Harbor loop is finished'
	});

	/** What a store would do. The word "Saved" appears only once this has answered. */
	let timer: ReturnType<typeof setTimeout> | undefined;
	function store() {
		outcome = 'saving';
		clearTimeout(timer);
		if (saves === 'soon') timer = setTimeout(() => settle('saved'), 400);
	}
	export function settle(next: 'saved' | 'failed' | 'offline') {
		outcome = next;
	}
	onDestroy(() => clearTimeout(timer));

	function answer(question: Question, value: string) {
		onheard?.(`${question}:${value}`);
		past = [...past, { picture: picture.id, answers: given }];
		answers = { ...answers, [picture.id]: { ...given, [question]: value } };
		store();
	}
	function undo() {
		const last = past.at(-1);
		if (!last) return;
		onheard?.('undo');
		past = past.slice(0, -1);
		answers = { ...answers, [last.picture]: last.answers };
		index = pictures.findIndex((item) => item.id === last.picture);
		store();
	}
	function go(to: number) {
		index = Math.max(0, Math.min(pictures.length - 1, to));
		outcome = undefined;
	}
	function next() {
		onheard?.('next');
		if (index === pictures.length - 1) view = 'finished';
		else go(index + 1);
	}
	function previous() {
		onheard?.('previous');
		go(index - 1);
	}
	function show(to: ReviewView) {
		onheard?.(`view:${to}`);
		view = to;
	}

	// The app binds the keys, with the guard in SegmentedControl's docs page.
	const takesLetters =
		'textarea, select, input:not([type="radio"], [type="checkbox"]), [contenteditable]:not([contenteditable="false"]), [role="combobox"], [role="listbox"], [role="menu"], [role="dialog"]';
	function shortcut(event: KeyboardEvent) {
		if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
		if (event.repeat || event.isComposing || !keysOn) return;
		if (shownPhase !== 'ready' || (view !== 'item' && view !== 'gallery')) return;
		const target = event.target as HTMLElement;
		if (target.closest(takesLetters) || document.querySelector('[role="dialog"]')) return;
		// Arrows, Home, End, Space and Enter belong to the group, and arrows to a scrolling region.
		const keepsArrows =
			target.closest('[role="radiogroup"], [role="tablist"], video') ||
			target.matches('[role="region"]');
		if (keepsArrows && !/^[^\s]$/.test(event.key)) return;
		const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
		if (key === 'ArrowRight') next();
		else if (key === 'ArrowLeft') previous();
		else if (key === 'g') show(view === 'item' ? 'gallery' : 'item');
		else if (key === 'z') undo();
		else if (!lookOnly && /^[1-5]$/.test(key)) answer('light', key);
		else return;
		event.preventDefault();
	}
</script>

<svelte:window onkeydown={shortcut} />

{#snippet thumb(id: string)}<Landscape seed={id} />{/snippet}

{#snippet stage()}
	<div class="picture" class:tall={index === 5}>
		<Landscape seed={picture.id} tall={index === 5} label={`Drawn landscape ${index + 1}`} />
	</div>
{/snippet}

{#snippet tools()}
	{#each [{ label: 'Smaller', icon: Minus }, { label: 'Larger', icon: Plus }, { label: 'Compare', icon: Columns }] as tool (tool.label)}
		<Tooltip
			label={tool.label}
			text={tool.label}
			iconOnly
			variant="quiet"
			onclick={() => onheard?.(tool.label.toLowerCase())}
		>
			{#snippet trigger()}<tool.icon size={18} aria-hidden="true" />{/snippet}
		</Tooltip>
	{/each}
{/snippet}

{#snippet rating(compact: boolean)}
	{#each questions as question (question.id)}
		<div class="question" class:compact>
			<span aria-hidden="true">{compact ? question.short : question.label}</span>
			<RadioGroup
				label={question.label}
				hideLabel
				hideIndicator
				orientation="horizontal"
				activation="manual"
				options={question.options}
				value={given[question.id]}
				onchange={(value) => answer(question.id, value)}
			/>
		</div>
	{/each}
	{#if !compact}<TextArea label="Note" placeholder="Add a note" rows={3} bind:value={note} />{/if}
{/snippet}

{#snippet details()}
	<MetadataList
		rows={[
			{ id: 'taken', label: 'Taken', value: 'Monday, 9:30' },
			{ id: 'size', label: 'Size', value: index === 5 ? '1000 × 1500' : '1500 × 1000' },
			{ id: 'source', label: 'Source', value: 'Drawn for this page' },
			{ id: 'version', label: 'Version', value: '3' }
		]}
	/>
{/snippet}

{#snippet bulkActions()}
	<Button variant="primary" disabled={!selected.length} onclick={() => onheard?.('file')}>
		File them
	</Button>
{/snippet}

{#snippet finished()}
	<p class="lead">Eight pictures have every answer.</p>
	<div class="again">
		<Button variant="primary" onclick={() => show('list')}>Back to the inbox</Button>
		<Button onclick={() => show('item')}>Look again</Button>
	</div>
{/snippet}

<ReviewDesk
	{view}
	onview={show}
	title={titles[view]}
	context="Harbor loop"
	status={view === 'list'
		? undefined
		: { label: view === 'finished' ? 'Every answer is in' : 'Up to date', tone: 'success' }}
	phase={shownPhase}
	onretry={() => {
		onheard?.('retry');
		retried = true;
	}}
	{places}
	{place}
	onplace={(id) => (place = id)}
	filters={place === 'inbox' ? filters : undefined}
	{filter}
	onfilter={(id) => (filter = id)}
	notice={place === 'inbox' && !noticed
		? { message: '3 walks untouched for three days', action: 'Clear them' }
		: undefined}
	onnotice={() => (noticed = true)}
	groups={place === 'inbox' ? groupsFor(filter) : library}
	onopen={(id) => {
		onheard?.(`open:${id}`);
		view = 'item';
	}}
	{selecting}
	{selected}
	onselecting={(on) => {
		selecting = on;
		selected = [];
	}}
	onselect={(id, on) => (selected = on ? [...selected, id] : selected.filter((one) => one !== id))}
	{bulkActions}
	{thumb}
	{stage}
	{tools}
	{items}
	current={picture.id}
	onitem={(id) => go(pictures.findIndex((item) => item.id === id))}
	answers={lookOnly ? undefined : rating}
	{details}
	save={lookOnly ? undefined : progress}
	onretrysave={store}
	onprevious={previous}
	onnext={next}
	onundo={lookOnly ? undefined : undo}
	canUndo={past.length > 0}
	{finished}
	{shortcuts}
	shortcutsOn={keysOn}
	onshortcuts={(on) => (keysOn = on)}
	{actions}
	{height}
	{...options}
/>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* The stage is a size container, so the picture can fit both of its sides. */
	.picture {
		inline-size: min(100cqw, 150cqh);
		aspect-ratio: 3 / 2;
		border-radius: var(--knead-radius-element, 12px);
		overflow: hidden;
	}
	.picture.tall {
		inline-size: min(100cqw, 66.66cqh);
		aspect-ratio: 2 / 3;
	}
	.picture > :global(svg) {
		display: block;
		inline-size: 100%;
		block-size: 100%;
	}
	.question {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
		font-size: 1rem;
		font-weight: 600;
	}
	.question.compact {
		grid-template-columns: 4.5rem minmax(0, 1fr);
		align-items: center;
		font-size: var(--knead-type-meta-size, 0.875rem);
	}
	.lead {
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
	}
	.again {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
</style>
