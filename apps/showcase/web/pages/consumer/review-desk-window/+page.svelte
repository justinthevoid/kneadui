<script lang="ts">
	// A desk that owns its whole window, as a real one does, on the template's public
	// options, snippets and `--knead-*` variables only: nothing here reaches for a part's name. It
	// has its own bar and save line, a flush panel people resize, tools on both sides of the
	// thumbnails, a contact sheet, a focus mode, and one column up to 800px. Everything is drawn.
	import { onMount, untrack } from 'svelte';
	import { Button, RadioGroup, StatusBadge, TextArea, ThemeProvider } from '@kneadui/core';
	import { ReviewDesk, type ReviewPiece } from '@kneadui/core/templates';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import Landscape from '../../../demo/Landscape.svelte';
	import { questions, startingAnswers, type Answers, type Question } from '../../../demo/review';

	let { url }: { url: URL } = $props();
	const query = untrack(() => url.searchParams);
	const mode = query.get('mode') === 'light' ? 'light' : 'dark';
	const motion = query.get('motion') === 'none' ? 'none' : 'system';
	const count = Number(query.get('count')) || 40;
	const pictures = Array.from({ length: count }, (_, index) => ({
		id: `picture-${index + 1}`,
		label: `Picture ${index + 1}`
	}));

	let ready = $state(false);
	let phone = $state(false);
	let contact = $state(false);
	let focused = $state(false);
	let gallery = $state(false);
	let index = $state(3);
	let width = $state(340);
	let kept = $state(340);
	let tab = $state<'ratings' | 'details'>('ratings');
	let reasons = $state(false);
	let answers = $state<Record<string, Answers>>({ ...startingAnswers });
	let past = $state<{ id: string; answers: Answers }[]>([]);
	let frame = $state(0);
	const picture = $derived(pictures[index]);
	const given = $derived(answers[picture.id] ?? {});
	const isDone = (id: string) => Object.keys(answers[id] ?? {}).length === questions.length;

	// What this app shows itself, or not at all, in each of its layouts.
	const hide = $derived<ReviewPiece[]>([
		'header',
		'save',
		'galleryButton',
		'doneMarks',
		...(phone ? (['actions'] as const) : []),
		...(contact ? (['strip', 'panel'] as const) : []),
		...(focused && !phone ? (['panel'] as const) : [])
	]);

	onMount(() => {
		const narrow = matchMedia('(max-width: 800px)');
		const read = () => (phone = narrow.matches);
		read();
		narrow.addEventListener('change', read);
		ready = true;
		return () => narrow.removeEventListener('change', read);
	});

	const go = (to: number) => (index = Math.max(0, Math.min(pictures.length - 1, to)));
	function answer(question: Question, value: string) {
		past = [...past, { id: picture.id, answers: given }];
		answers = { ...answers, [picture.id]: { ...given, [question]: value } };
	}
	function undo() {
		const last = past.at(-1);
		if (!last) return;
		past = past.slice(0, -1);
		answers = { ...answers, [last.id]: last.answers };
		go(pictures.findIndex(({ id }) => id === last.id));
	}
	/** This app's own keys, bound to the window and with no look at `defaultPrevented`. */
	function keys(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		if ((event.target as Element).closest('textarea, [role="radiogroup"]')) return;
		if (event.key === 'ArrowRight') go(index + 1);
		else if (event.key === 'ArrowLeft') go(index - 1);
		else if (event.key === 'e') contact = !contact;
		else if (event.key === 'd') focused = !focused;
		else return;
		event.preventDefault();
	}
</script>

<svelte:head><title>Review desk in a window — Knead UI</title></svelte:head>
<svelte:window onkeydown={keys} />

{#snippet thumb(id: string)}
	<span class="thumb" class:dim={id !== picture.id && !phone}>
		<Landscape seed={id} />
		{#if isDone(id)}<span class="done"></span>{/if}
	</span>
{/snippet}

{#snippet stage()}
	{#if contact}
		<div class="sheet" role="group" aria-label="Contact sheet">
			{#each pictures as item, at (item.id)}
				<button
					type="button"
					aria-label={`Inspect ${item.label}`}
					onclick={() => {
						go(at);
						contact = false;
					}}><Landscape seed={item.id} /></button
				>
			{/each}
		</div>
	{:else}
		<button type="button" class="picture" onclick={() => (gallery = true)}>
			<Landscape seed={picture.id} label={`Drawn landscape ${index + 1}`} />
		</button>
	{/if}
{/snippet}

{#snippet tools(column: boolean)}
	<Button size="sm" variant="quiet" label={column ? 'Fit' : 'Fit to window'} />
	{#if !column}<Button size="sm" variant="quiet" label="Compare" />{/if}
{/snippet}
{#snippet toolsAfter(column: boolean)}
	<Button size="sm" variant="quiet" label="Dismiss" />
	{#if !column}<Button size="sm" variant="quiet" label="Fullscreen" />{/if}
{/snippet}

{#snippet panelTop()}
	{#if !phone}
		<h2>Your review <small>{Object.keys(given).length} / {questions.length}</small></h2>
	{/if}
	<div class="tabs" role="group" aria-label="Panel section">
		<Button size="sm" aria-pressed={tab === 'ratings'} onclick={() => (tab = 'ratings')}
			>Ratings</Button
		>
		<Button size="sm" aria-pressed={tab === 'details'} onclick={() => (tab = 'details')}
			>Details</Button
		>
	</div>
{/snippet}

<!-- This panel scrolls itself, so its reasons can open over the picture. -->
{#snippet rating(compact: boolean)}
	<div class="scroller">
		{#if tab === 'ratings'}
			{#each questions as question (question.id)}
				<p class="ask">{question.label}</p>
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
			{/each}
			{#if !compact}<TextArea label="Note" rows={3} value="" />{/if}
		{:else}
			{#each { length: 24 }, line (line)}<p>Generation detail {line + 1}</p>{/each}
		{/if}
	</div>
	<div class="reasons">
		<Button size="sm" aria-expanded={reasons} onclick={() => (reasons = !reasons)}>Reasons</Button>
		{#if reasons}<div class="reason-list" role="group" aria-label="Reasons">
				Too soft, too dark, tilted
			</div>{/if}
	</div>
{/snippet}

<ThemeProvider {mode} {motion} desk>
	<div class="window" data-ready={ready} data-kept={kept}>
		<header>
			<a href="/consumer">Inbox</a>
			<h1>Harbor loop</h1>
			<span>{index + 1} of {count}</span>
			<Button size="sm" aria-pressed={contact} onclick={() => (contact = !contact)}>Contact</Button>
			<Button size="sm" aria-pressed={focused} onclick={() => (focused = !focused)}>Focus</Button>
		</header>
		<section class="saves" aria-label="Saving">
			<StatusBadge label="Preview only, nothing is sent" />
		</section>
		<main bind:clientHeight={frame} style:--knead-review-answers-max={`${frame * 0.7}px`}>
			<ReviewDesk
				view="item"
				onview={() => {}}
				title="Harbor loop"
				height="fill"
				edges="flush"
				columnBelow={phone ? Infinity : 0}
				{hide}
				items={pictures.map((item) => ({ ...item, done: isDone(item.id) }))}
				current={picture.id}
				onitem={(id) => go(pictures.findIndex((item) => item.id === id))}
				panelSize={{ width, min: 292, max: 480 }}
				onpanelsize={(next, settled) => {
					width = next;
					if (settled) kept = next;
				}}
				toolsInColumn
				answers={rating}
				scrollAnswers={false}
				onprevious={() => go(index - 1)}
				onnext={() => go(index + 1)}
				canNext={index < pictures.length - 1}
				onundo={undo}
				canUndo={past.length > 0}
				{panelTop}
				{thumb}
				{stage}
				{tools}
				{toolsAfter}
			/>
		</main>
	</div>
	{#if gallery}
		<div class="gallery" role="dialog" aria-label="Gallery">
			<Button onclick={() => (gallery = false)}>Close</Button>
		</div>
	{/if}
</ThemeProvider>

<style>
	:global(html),
	:global(body) {
		margin: 0;
	}
	.window {
		--line: color-mix(in srgb, currentColor 16%, transparent);
		display: flex;
		flex-direction: column;
		block-size: 100dvh;
		color: var(--knead-text, CanvasText);
		font-family: var(--knead-font-body, inherit);
	}
	header,
	.saves {
		display: flex;
		flex: none;
		align-items: center;
		gap: 12px;
		padding: 6px 16px;
		border-block-end: 1px solid var(--line);
	}
	header a {
		color: inherit;
	}
	h1,
	h2,
	p {
		margin: 0;
	}
	h1 {
		flex: 1;
		min-inline-size: 0;
		font-size: 1rem;
	}
	h2 {
		margin-block-end: 8px;
		font-size: 1.1rem;
	}
	small {
		font-weight: 400;
	}
	/* The desk's own measures and colours, all through the template's variables. */
	main {
		--knead-review-stage: #0e0f11;
		--knead-review-panel-pad: 0;
		--knead-review-panel-top-pad: 14px 20px 10px;
		--knead-review-strip-pad: 5px 24px 3px;
		--knead-review-actions-pad: 10px 16px 12px;
		--knead-review-thumb-width: 40px;
		--knead-review-thumb-height: 50px;
		--knead-review-thumb-radius: 6px;
		--knead-review-thumb-current: 2px solid var(--knead-accent);
		flex: 1 1 auto;
		min-block-size: 0;
	}
	@media (max-width: 800px) {
		main {
			--knead-review-strip-pad: 8px 12px;
			--knead-review-panel-top-pad: 10px 12px 6px;
		}
		header {
			flex-wrap: wrap;
		}
	}
	.thumb {
		position: relative;
		display: block;
		block-size: 100%;
	}
	.thumb > :global(svg) {
		display: block;
		inline-size: 100%;
		block-size: 100%;
	}
	.dim:not(:hover) > :global(svg) {
		filter: brightness(0.68);
	}
	.done {
		position: absolute;
		inset: auto 2px 2px auto;
		inline-size: 10px;
		block-size: 10px;
		border: 2px solid #0e0f11;
		border-radius: 50%;
		background: #6fcf8f;
	}
	.picture {
		inline-size: min(100cqw, 150cqh);
		aspect-ratio: 3 / 2;
		padding: 0;
		border: 0;
		background: none;
		cursor: zoom-in;
	}
	.picture > :global(svg) {
		display: block;
		inline-size: 100%;
		block-size: 100%;
	}
	.sheet {
		box-sizing: border-box;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 14px;
		align-content: start;
		inline-size: 100%;
		block-size: 100%;
		padding: 20px;
		overflow-y: auto;
	}
	.sheet button {
		aspect-ratio: 3 / 2;
		padding: 0;
		border: 0;
		background: none;
	}
	.sheet :global(svg) {
		inline-size: 100%;
		block-size: 100%;
	}
	.tabs {
		display: flex;
		gap: 8px;
	}
	.scroller {
		display: grid;
		flex: 1 1 auto;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 8px;
		min-block-size: 0;
		padding: 8px 20px 16px;
		overflow-y: auto;
	}
	.ask {
		font-weight: 600;
	}
	.reasons {
		position: relative;
		flex: none;
		padding: 6px 20px;
	}
	.reason-list {
		position: absolute;
		inset-block-end: calc(100% + 6px);
		inset-inline-end: 12px;
		box-sizing: border-box;
		inline-size: min(420px, 100vw - 24px);
		block-size: 300px;
		padding: 16px;
		border: 1px solid var(--line);
		border-radius: 14px;
		background: var(--knead-surface-raised, Canvas);
	}
	.gallery {
		position: fixed;
		inset: 0;
		z-index: 10;
		display: grid;
		place-items: center;
		background: #0e0f11;
	}
</style>
