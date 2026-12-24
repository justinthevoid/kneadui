<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { FileInput as RootFileInput, ThemeProvider, type ThemeMode } from '@kneadui/core';
	import {
		FileInput,
		type FileInputEntry,
		type FileInputSelection
	} from '@kneadui/core/file-input';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const host = params.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(host) ? createHostStub(host) : undefined;
	if (stub) setKneadHost(stub.port);
	const asked = params.get('mode');
	const mode: ThemeMode = asked === 'host' ? 'host' : asked === 'dark' ? 'dark' : 'light';

	type Reference = FileInputEntry & { readonly role: string };
	let entries = $state.raw<Reference[]>([]);
	let source = $state.raw<readonly FileInputEntry[]>([]);
	let events = $state.raw<
		{
			origin: string;
			replaceId?: string;
			files: { name: string; size: number; type: string }[];
			identity: boolean;
		}[]
	>([]);
	let removals = $state.raw<string[]>([]);
	let received: readonly File[] = [];
	let error = $state('');
	let singleError = $state('');
	let ready = $state(false);
	let disabled = $state(false);
	let groupDisabled = $state(true);
	let readOnly = $state(false);
	let allowDrop = $state(true);
	let retain = $state(false);
	let submitCount = $state(0);
	let sequence = 0;
	let expected: readonly File[] | undefined;
	let reads = $state(0);

	// Tests record the native File references at the capture phase, before
	// the transient picker is cleared. No byte access is performed.
	function capture(e: Event) {
		const target = e.target as HTMLInputElement | null;
		if (target?.type === 'file') expected = Array.from(target.files ?? []);
	}
	function captureDrop(e: DragEvent) {
		expected = Array.from(e.dataTransfer?.files ?? []);
	}
	function choose(selection: FileInputSelection) {
		received = selection.files;
		const identity =
			!!expected &&
			expected.length === selection.files.length &&
			expected.every((file, i) => file === selection.files[i]);
		events = [
			...events,
			{
				origin: selection.origin,
				replaceId: selection.replaceId,
				files: selection.files.map((f) => ({ name: f.name, size: f.size, type: f.type })),
				identity
			}
		];
		expected = undefined;
		const batch = selection.files;
		// Scribe-shaped policy, deliberately not a component default.
		if (batch.some((f) => !['image/png', 'image/jpeg'].includes(f.type))) {
			error = 'Select a PNG or JPEG image.';
			return;
		}
		if (batch.some((f) => f.size > 64 * 1024 * 1024)) {
			error = 'An image exceeds the 64 MiB reference limit.';
			return;
		}
		const id = selection.replaceId;
		if (id !== undefined) {
			if (batch.length !== 1 || !entries.some((entry) => entry.id === id)) {
				error = 'Select one replacement for an existing reference.';
				return;
			}
			entries = entries.map((entry) => (entry.id === id ? { ...entry, file: batch[0] } : entry));
		} else {
			if (entries.length + batch.length > 4) {
				error = 'Choose at most four references.';
				return;
			}
			entries = [
				...entries,
				...batch.map((file) => ({
					id: 'ref-' + ++sequence,
					file,
					role: entries.length === 0 && sequence === 1 ? 'Composition' : 'Inspiration'
				}))
			];
		}
		error = '';
	}
	function chooseSingle(selection: FileInputSelection) {
		if (selection.files.length !== 1) {
			singleError = 'Choose exactly one source image.';
			return;
		}
		source = [{ id: 'source', file: selection.files[0] }];
		singleError = '';
	}
	function remove(id: string) {
		removals = [...removals, id];
		if (!retain) entries = entries.filter((entry) => entry.id !== id);
	}
	function seedMetadata() {
		// Owner fixture only; synthetic files, no imported bytes.
		entries = [
			{
				id: 'seed-1',
				file: new File([], 'a'.repeat(140) + '.png', { type: 'image/png', lastModified: 0 }),
				role: 'Composition'
			},
			{
				id: 'seed-2',
				file: new File([], 'untyped-reference', { lastModified: 0 }),
				role: 'Inspiration'
			}
		];
		error = '';
	}

	onMount(() => {
		const root = document.querySelector('main')!;
		root.addEventListener('change', capture, true);
		root.addEventListener('drop', captureDrop, true);
		ready = true;
		return () => {
			root.removeEventListener('change', capture, true);
			root.removeEventListener('drop', captureDrop, true);
			stub?.close();
		};
	});
</script>

<svelte:head><title>FileInput — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<ThemeProvider {mode} motion="none">
		<section class="example" aria-label="File field examples">
			<h1>Local image references</h1>
			<p data-testid="same-parts">{FileInput === RootFileInput}</p>
			<form
				onsubmit={(e) => {
					e.preventDefault();
					submitCount += 1;
					if (!entries.length) error = 'Choose at least one reference.';
				}}
			>
				<p id="ref-help">Keep the original image bytes.</p>
				<FileInput
					label="Inspiration images"
					id="inspiration"
					description="PNG or JPEG · 64 MiB each · up to four references."
					aria-describedby="ref-help"
					required
					multiple
					accept="image/png,image/jpeg"
					dropzone={allowDrop}
					{entries}
					{disabled}
					readonly={readOnly}
					{error}
					onfiles={choose}
					onremove={remove}
				>
					{#snippet thumbnail(entry)}
						<span class="role" data-testid={'role-' + entry.id}
							>{entries.find((item) => item.id === entry.id)?.role}</span
						>
					{/snippet}
				</FileInput>
				<FileInput
					label="Edit source"
					id="source"
					accept="image/png,image/jpeg"
					dropzone
					entries={source}
					error={singleError}
					onfiles={chooseSingle}
					onremove={() => (source = [])}
				/>
				<FileInput
					label="Unavailable references"
					disabled
					onfiles={() => {
						reads += 1;
					}}
				/>
				<button type="submit">Submit locally</button>
			</form>
			<fieldset disabled={groupDisabled}>
				<legend>Native disabled group</legend>
				<FileInput label="Grouped reference" id="grouped-reference" dropzone onfiles={choose} />
			</fieldset>
			<button type="button" onclick={() => (groupDisabled = !groupDisabled)}
				>Toggle native group</button
			>
			<div class="actions">
				<button type="button" onclick={() => (disabled = !disabled)}>Toggle disabled</button>
				<button type="button" onclick={() => (readOnly = !readOnly)}>Toggle read-only</button>
				<button type="button" onclick={() => (allowDrop = !allowDrop)}>Toggle drop</button>
				<button type="button" onclick={() => (retain = !retain)}>Toggle retain on remove</button>
				<button type="button" onclick={seedMetadata}>Show adverse metadata</button>
				<button type="button" onclick={() => (entries = [...entries].reverse())}
					>Reverse owner order</button
				>
			</div>
			<p>
				Selections: <span data-testid="events">{events.length}</span> · Removals:
				<span data-testid="removals">{removals.length}</span>
				· Local submits: <span data-testid="submits">{submitCount}</span>
			</p>
			<p data-testid="disabled-events">{reads}</p>
			<pre data-testid="last-selection">{JSON.stringify(events.at(-1))}</pre>
			<pre data-testid="owner">{JSON.stringify(
					entries.map((e) => ({
						id: e.id,
						name: e.file.name,
						size: e.file.size,
						role: e.role,
						original: received.includes(e.file)
					}))
				)}</pre>
			<pre data-testid="last-removal">{JSON.stringify(removals.at(-1))}</pre>
		</section>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 42rem;
			padding: 1rem;
			margin: auto;
		}
		.example {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			gap: 1rem;
			padding: 1rem;
			min-inline-size: 0;
			color: var(--knead-text);
			background: var(--knead-surface-resting, var(--knead-desk));
		}
		form {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			gap: 1rem;
			min-inline-size: 0;
		}
		h1,
		p,
		pre {
			margin: 0;
			white-space: pre-wrap;
			overflow-wrap: anywhere;
		}
		/* These are fixture-owner controls, not the packaged components.
		   Explicit paired colors avoid a dark text scheme on WebKit's light native button face. */
		button {
			appearance: none;
			background: var(--knead-surface-raised, #fff);
			color: var(--knead-text, #292620);
			border: 1px solid var(--knead-text-secondary, #696158);
			border-radius: var(--knead-radius-element, 0.75rem);
			justify-self: start;
			font: inherit;
			max-inline-size: 100%;
			overflow-wrap: anywhere;
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem;
		}
		.role {
			font-size: 0.875rem;
			color: var(--knead-text-secondary);
			overflow-wrap: anywhere;
		}
		button:focus-visible {
			outline: 2px solid var(--knead-focus, #805229);
			outline-offset: 2px;
		}
		@media (forced-colors: active) {
			button {
				/* Keep the paired system colors rather than an incompatible
				   mixed native palette. The user agent still supplies the colors. */
				forced-color-adjust: none;
				background: Canvas;
				color: CanvasText;
				border-color: CanvasText;
			}
			button:focus-visible {
				outline-color: Highlight;
			}
		}
	}
</style>
