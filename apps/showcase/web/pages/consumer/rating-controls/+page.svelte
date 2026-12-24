<script lang="ts">
	// The parts as a review desk uses them: ratings that save on change, icon toggles,
	// reason chips, a save status, and the app's own letter shortcuts beside a SegmentedControl.
	import { onMount, untrack } from 'svelte';
	import {
		Chip,
		RadioGroup,
		SegmentedControl,
		StatusBadge,
		TextField,
		ThemeProvider,
		Tooltip,
		type KneadDensity
	} from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import Columns from '@lucide/svelte/icons/columns-2';
	import Undo from '@lucide/svelte/icons/undo-2';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const host = params.get('host') ?? 'chatgpt';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(host) ? createHostStub(host) : undefined;
	if (stub) setKneadHost(stub.port);
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	const dir = params.get('dir') === 'rtl' ? 'rtl' : 'ltr';
	const densities: KneadDensity[] = ['comfortable', 'compact', 'touch'];
	const density = densities.find((name) => name === params.get('density')) ?? 'comfortable';

	let ready = $state(false);
	let likeness = $state<string>();
	let answer = $state<string>();
	let named = $state<string>();
	let standard = $state<string>();
	let saves = $state<string[]>([]);
	let submitted = $state('');
	let compare = $state(false);
	let locked = $state(true);
	let undone = $state(0);
	let eyes = $state(false);
	let view = $state<string | undefined>('quick');
	let shortcuts = $state<string[]>([]);

	const scale = ['Little', 'Some', 'Fair', 'Strong', 'Exact'].map((short, index) => ({
		value: String(index + 1),
		label: `${index + 1} · ${short} resemblance`,
		short,
		number: index + 1
	}));
	const answers = [
		{ value: 'use', label: 'Use as-is' },
		{ value: 'skip', label: 'Not offered', disabled: true },
		{ value: 'needs_work', label: 'Needs work' },
		{ value: '', label: 'Cannot judge' }
	];
	const save = (value: string) => saves.push(value);

	// The guidance in SegmentedControl's docs page.
	const takesLetters =
		'textarea, select, input:not([type="radio"], [type="checkbox"]), [contenteditable]:not([contenteditable="false"]), [role="combobox"], [role="listbox"], [role="menu"]';
	function shortcut(event: KeyboardEvent) {
		if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
		const target = event.target as HTMLElement;
		if (target.closest(takesLetters)) return;
		// Arrows, Home, End, Space and Enter belong to the group.
		if (target.closest('[role="radiogroup"]') && !/^[^\s]$/.test(event.key)) return;
		if (event.key === 'e' || event.key === 'ArrowRight') shortcuts.push(event.key);
	}

	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Rating controls — Knead UI</title></svelte:head>
<svelte:window onkeydown={shortcut} />
<main data-ready={ready} {dir}>
	<ThemeProvider {mode} {density} motion="none">
		<div class="example">
			<h1>Rating controls</h1>

			<section data-testid="scale" aria-label="Scale">
				<h2>Resemblance</h2>
				<RadioGroup
					label="Likeness"
					hideLabel
					hideIndicator
					layout="stacked"
					orientation="horizontal"
					activation="manual"
					options={scale}
					bind:value={likeness}
					onchange={save}
				/>
				<button type="button" onclick={() => (likeness = undefined)}>Clear likeness</button>
				<p data-testid="saves">{saves.join('|')}</p>
			</section>

			<section data-testid="answers" aria-label="Answers">
				<RadioGroup
					label="Answer"
					hideIndicator
					activation="manual"
					options={answers}
					bind:value={answer}
					onchange={save}
				/>
				<form
					onsubmit={(event) => {
						event.preventDefault();
						submitted = JSON.stringify([...new FormData(event.currentTarget)]);
					}}
				>
					<RadioGroup
						label="Named answer"
						name="verdict"
						orientation="horizontal"
						hideIndicator
						activation="manual"
						options={answers}
						bind:value={named}
						onchange={save}
					/>
					<button type="submit">Send answer</button>
					<p data-testid="submitted">{submitted}</p>
				</form>
				<RadioGroup
					label="Standard answer"
					options={answers}
					bind:value={standard}
					onchange={save}
				/>
				<RadioGroup
					label="Stacked with circles"
					layout="stacked"
					orientation="horizontal"
					options={scale.slice(0, 3)}
					value="2"
				/>
				<RadioGroup
					label="Long words"
					hideIndicator
					orientation="horizontal"
					options={[
						{ value: 'a', label: 'Unmistakablyrecognisablewithoutanyhesitation' },
						{ value: 'b', label: 'No' }
					]}
					value="b"
				/>
			</section>

			<section data-testid="actions" aria-label="Actions">
				<Tooltip
					label="Compare"
					text="Compare with the reference"
					iconOnly
					variant="quiet"
					aria-pressed={compare}
					buttonClass="canvas-tool"
					class="canvas-tool-root"
					onclick={() => (compare = !compare)}
				>
					{#snippet trigger()}<Columns size={18} aria-hidden="true" />{/snippet}
				</Tooltip>
				<Tooltip label="Undo" text="Undo" iconOnly onclick={() => undone++}>
					{#snippet trigger()}<Undo size={18} aria-hidden="true" />{/snippet}
				</Tooltip>
				<Tooltip
					label="Pin issue"
					text="Rate the quality first."
					iconOnly
					disabled={locked}
					hideDisabledHint
				>
					{#snippet trigger()}<Undo size={18} aria-hidden="true" />{/snippet}
				</Tooltip>
				<fieldset disabled={locked}>
					<legend>Group</legend>
					<Tooltip label="Mark area" text="Unlock the group first." hideDisabledHint />
				</fieldset>
				<Tooltip label="Redo" text="Nothing to redo." disabled />
				<button type="button" onclick={() => (locked = !locked)}>Toggle lock</button>
				<p data-testid="undone">{undone}</p>
			</section>

			<section data-testid="chips" aria-label="Reasons">
				<Chip label="Eyes" hideCheck selected={eyes} onselect={(next) => (eyes = next)} />
				<Chip label="Light" hideCheck onselect={() => {}} />
				<Chip label="Pose" selected onselect={() => {}} />
			</section>

			<section data-testid="status" aria-label="Status">
				<StatusBadge label="Offline · on this device" state="offline" class="save-status" />
				<StatusBadge label="Review stored" state="saved" hideState />
				<StatusBadge label="On this device" state="pending" />
				<StatusBadge label="Error log" state="saved" class="log-status" />
				<StatusBadge label="Error log" state="error" />
				<StatusBadge label="Plain" class="plain-status" />
			</section>

			<section data-testid="shortcuts" aria-label="Shortcuts">
				<SegmentedControl
					label="Mode"
					options={[
						{ value: 'quick', label: 'Quick' },
						{ value: 'detailed', label: 'Detailed' }
					]}
					bind:value={view}
				/>
				<TextField label="Note" />
				<p data-testid="heard">{shortcuts.join('|')}</p>
			</section>
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 40rem;
			margin: auto;
		}
		.example,
		section,
		form {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			gap: 1rem;
			min-inline-size: 0;
		}
		.example {
			padding: 1rem;
			color: var(--knead-text);
			background: var(--knead-surface-resting);
		}
		h1,
		h2,
		p {
			margin: 0;
			overflow-wrap: anywhere;
		}
		[data-testid='actions'],
		[data-testid='chips'],
		[data-testid='status'] {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
		}
	}
</style>
