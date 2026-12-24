<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		TextField as RootTextField,
		TextArea as RootTextArea,
		ThemeProvider,
		type MotionPreference,
		type ThemeMode
	} from '@kneadui/core';
	import { TextField } from '@kneadui/core/text-field';
	import { TextArea } from '@kneadui/core/text-area';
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
	let mode = $state<ThemeMode>(
		params.get('mode') === 'host' ? 'host' : params.get('mode') === 'dark' ? 'dark' : 'light'
	);
	const motions: MotionPreference[] = ['system', 'reduced', 'none'];
	const motion = motions.find((v) => v === params.get('motion')) ?? 'system';
	let ready = $state(false);
	let caption = $state('Morning light');
	let search = $state('studio');
	let clears = $state(0);
	let inputs = $state(0);
	let submits = $state(0);
	let error = $state('');
	let fixed = $state('Fixed draft');
	let prompt = $state('');
	let unwrapped = $state('');
	let readonly = $state(false);
	const json = JSON.stringify(
		{
			prompt: 'A'.repeat(240),
			shots: Array.from({ length: 12 }, (_, i) => ({ seed: i, note: 'Reference' }))
		},
		null,
		2
	);

	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Forms — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<ThemeProvider {mode} {motion}>
		<section class="example" aria-label="Form examples">
			<h1>Form fields</h1>
			<p data-testid="same-parts">{TextField === RootTextField && TextArea === RootTextArea}</p>
			<button type="button" onclick={() => (mode = mode === 'light' ? 'dark' : 'light')}
				>Toggle theme</button
			>
			<form
				onsubmit={(e) => {
					e.preventDefault();
					submits += 1;
				}}
			>
				<p id="external-help">Visible in the shot list.</p>
				<TextField
					label="Search shots"
					id="shot-search"
					name="query"
					variant="search"
					hideLabel
					clearLabel="Clear shots"
					bind:value={search}
					onclear={() => (clears += 1)}
					oninput={() => (inputs += 1)}
					aria-describedby="external-help"
				>
					{#snippet prefix()}ID{/snippet}
					{#snippet suffix()}All{/snippet}
				</TextField>
				<TextArea
					label="Caption"
					id="caption"
					name="caption"
					required
					description="Describe the scene."
					{error}
					aria-describedby="external-help"
					bind:value={caption}
					minRows={2}
					maxRows={5}
					{readonly}
				/>
				<button type="button" onclick={() => (error = error ? '' : 'Caption needs a subject.')}
					>Toggle error</button
				>
				<button
					type="button"
					onclick={() => (caption = 'App supplied caption\nSecond line\nThird line')}
					>Replace caption</button
				>
				<button type="button" onclick={() => (readonly = !readonly)}>Toggle read-only</button>
				<TextArea label="JSON export" variant="mono" value={json} readonly rows={3} maxRows={5} />
				<TextArea label="Fixed notes" bind:value={fixed} grow={false} rows={3} maxRows={6} />
				<TextArea
					label="Prompt draft"
					bind:value={prompt}
					rows={2}
					maxRows={5}
					description="Write a prompt; editing does not run it."
				/>
				<TextArea label="Unwrapped draft" bind:value={unwrapped} wrap="off" rows={2} maxRows={5} />
				<TextArea label="Unavailable notes" value="Saved" disabled />
				<TextField label="Required name" value="Scene 1" required />
				<TextField label="External invalid" value="?" aria-invalid="grammar" />
				<button type="submit">Submit locally</button>
			</form>
			<p data-testid="caption">{caption}</p>
			<p data-testid="search">{search}</p>
			<p data-testid="clears">{clears}</p>
			<p data-testid="inputs">{inputs}</p>
			<p data-testid="submits">{submits}</p>
		</section>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 44rem;
			margin: auto;
			padding: 1rem;
		}
		.example {
			display: grid;
			gap: 1rem;
			min-inline-size: 0;
			padding: 1rem;
			color: var(--knead-text);
			background: var(--knead-surface-resting, var(--knead-desk));
		}
		form {
			display: grid;
			gap: 1rem;
			min-inline-size: 0;
		}
		p {
			margin: 0;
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
