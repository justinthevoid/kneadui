<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { MetadataList } from '@kneadui/core/metadata-list';
	import { RadioGroup } from '@kneadui/core/radio-group';
	import {
		ReviewDesk,
		type ReviewDeskProps,
		type ReviewSave,
		type ReviewView
	} from '@kneadui/core/templates';

	// A whole screen takes the defaults. Inside a longer page, pass a height and heading level 2.
	let { height, headingLevel }: Pick<ReviewDeskProps, 'height' | 'headingLevel'> = $props();

	// Replace these with your adapter's data.
	const pictures = [
		{ id: 'pier', label: 'Pier', sky: '#b8cfd8', land: '#4f8192' },
		{ id: 'ridge', label: 'Ridge', sky: '#d9c9bd', land: '#96664c' },
		{ id: 'orchard', label: 'Orchard', sky: '#c5d6bd', land: '#5f8c4e' }
	];
	const marks = ['1', '2', '3', '4', '5'].map((value) => ({ value, label: value }));
	const shortcuts = [
		{ id: 'previous', key: '←', label: 'Previous picture' },
		{ id: 'next', key: '→', label: 'Next picture' },
		{ id: 'mark', key: '1–5', label: 'Give a mark' }
	];

	let view = $state<ReviewView>('item');
	let index = $state(0);
	let given = $state<Record<string, string>>({ pier: '4' });
	let save = $state<ReviewSave>();
	let keysOn = $state(true);
	const picture = $derived(pictures[index]);

	// Your store. The desk says "Saved" only when this has answered.
	async function store(id: string, mark: string) {
		await new Promise((resolve) => setTimeout(resolve, 500));
		return { id, mark };
	}
	async function mark(value: string) {
		const { id } = picture;
		given = { ...given, [id]: value };
		save = { state: 'saving' };
		try {
			await store(id, value);
			if (picture.id === id && given[id] === value) save = { state: 'saved' };
		} catch {
			save = { state: 'failed' };
		}
	}
	function go(to: number) {
		if (to >= pictures.length) view = 'finished';
		else index = Math.max(0, to);
		save = undefined;
	}

	// The app binds its own keys. Letters and digits never fire from a field or an open panel, and
	// arrows stay with the control that uses them.
	const takesLetters =
		'textarea, select, input:not([type="radio"], [type="checkbox"]), [contenteditable]:not([contenteditable="false"]), [role="combobox"], [role="listbox"], [role="menu"], [role="dialog"]';
	function shortcut(event: KeyboardEvent) {
		if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
		if (event.repeat || event.isComposing || !keysOn) return;
		if (view !== 'item' && view !== 'gallery') return;
		const target = event.target as HTMLElement;
		if (target.closest(takesLetters)) return;
		const keepsArrows =
			target.closest('[role="radiogroup"], [role="tablist"], video') ||
			target.matches('[role="region"]');
		if (keepsArrows && !/^[^\s]$/.test(event.key)) return;
		if (event.key === 'ArrowRight') go(index + 1);
		else if (event.key === 'ArrowLeft') go(index - 1);
		else if (/^[1-5]$/.test(event.key)) void mark(event.key);
		else return;
		event.preventDefault();
	}
</script>

{#snippet drawing(shown: (typeof pictures)[number])}
	<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
		<rect width="300" height="200" fill={shown.sky} />
		<path d="M0 150 96 74l70 56 40-32 94 68v34H0z" fill={shown.land} />
	</svg>
{/snippet}
{#snippet thumb(id: string)}
	{@render drawing(pictures.find((one) => one.id === id) ?? pictures[0])}
{/snippet}
{#snippet stage()}
	<div class="picture" role="img" aria-label={picture.label}>{@render drawing(picture)}</div>
{/snippet}

{#snippet answers()}
	<RadioGroup
		label="How good is it?"
		orientation="horizontal"
		hideIndicator
		activation="manual"
		options={marks}
		value={given[picture.id]}
		onchange={mark}
	/>
{/snippet}
{#snippet details()}
	<MetadataList rows={[{ id: 'source', label: 'Source', value: 'Drawn for this page' }]} />
{/snippet}
{#snippet finished()}
	<Button variant="primary" onclick={() => (view = 'list')}>Back to the list</Button>
{/snippet}

<!-- Keys work while focus is on the desk. On a screen of its own, bind them to the window. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div onkeydown={shortcut}>
	<ReviewDesk
		{view}
		onview={(next) => (view = next)}
		title={view === 'list'
			? 'Inbox'
			: view === 'finished'
				? 'All done'
				: `${picture.label}, ${index + 1} of ${pictures.length}`}
		groups={[{ id: 'pictures', rows: pictures.map(({ id, label }) => ({ id, title: label })) }]}
		onopen={(id) => {
			go(pictures.findIndex((one) => one.id === id));
			view = 'item';
		}}
		items={pictures.map(({ id, label }) => ({ id, label, done: Boolean(given[id]) }))}
		current={picture.id}
		onitem={(id) => go(pictures.findIndex((one) => one.id === id))}
		onprevious={() => go(index - 1)}
		onnext={() => go(index + 1)}
		onretrysave={() => mark(given[picture.id])}
		{thumb}
		{stage}
		{answers}
		{details}
		{finished}
		{save}
		{shortcuts}
		shortcutsOn={keysOn}
		onshortcuts={(on) => (keysOn = on)}
		{height}
		{headingLevel}
	/>
</div>

<style>
	/* The stage is a size container: 100cqw and 100cqh are its two sides. */
	.picture {
		inline-size: min(100cqw, 150cqh);
		aspect-ratio: 3 / 2;
	}
	.picture > :global(svg) {
		display: block;
		inline-size: 100%;
		block-size: 100%;
		border-radius: 12px;
	}
</style>
