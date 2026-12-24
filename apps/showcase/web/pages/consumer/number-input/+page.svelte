<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { NumberInput as RootNumberInput, ThemeProvider, type ThemeMode } from '@kneadui/core';
	import {
		NumberInput,
		type NumberInputDraft,
		type NumberInputCommitReason
	} from '@kneadui/core/number-input';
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

	let ready = $state(false);
	let width = $state('1024');
	let resetKey = $state(0);
	let error = $state('');
	let readOnly = $state(false);
	let disabled = $state(false);
	let max = $state(8192);
	let widthStep = $state<number | 'any'>(16);
	let draft = $state.raw<NumberInputDraft | undefined>();
	let commits = $state.raw<{ draft: NumberInputDraft; reason: NumberInputCommitReason }[]>([]);
	let height = $state('1536');
	let duration = $state('0.3');
	let submits = $state(0);
	let drafts = $state(0);
	let decimalDraft = $state.raw<NumberInputDraft | undefined>();
	let decimalCommits = $state(0);
	let externalForm = $state(false);
	let externalCommits = $state(0);

	function commit(next: NumberInputDraft, reason: NumberInputCommitReason) {
		commits = [...commits, { draft: next, reason }];
		if (!next.valid || next.kind !== 'number') {
			error = 'Use a whole multiple of 16 within the canvas limits.';
			return;
		}
		error = '';
		width = next.raw;
	}
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>NumberInput — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<ThemeProvider {mode} motion="none">
		<section class="example" aria-label="Number field examples">
			<h1>Canvas dimensions and time</h1>
			<p data-testid="same-parts">{NumberInput === RootNumberInput}</p>
			<form
				onsubmit={(e) => {
					e.preventDefault();
					submits += 1;
				}}
			>
				<p id="external-help">The model controls valid dimensions.</p>
				<NumberInput
					label="Canvas width"
					id="canvas-width"
					name="width"
					value={width}
					min={16}
					{max}
					step={widthStep}
					unit="px"
					description="Use multiples of 16."
					aria-describedby="external-help"
					required
					{error}
					{resetKey}
					readonly={readOnly}
					{disabled}
					ondraft={(next) => {
						draft = next;
						drafts += 1;
					}}
					oncommit={commit}
				/>
				<NumberInput
					label="Canvas height"
					name="height"
					value={height}
					min={16}
					max={8192}
					step={16}
					unit="px"
					stepButtons={false}
					oncommit={(next) => {
						if (next.valid && next.kind === 'number') height = next.raw;
					}}
				/>
				<NumberInput
					label="Duration"
					value={duration}
					min={0}
					max={10}
					step={0.1}
					unit="seconds"
					ondraft={(next) => (decimalDraft = next)}
					oncommit={(next) => {
						decimalCommits += 1;
						if (next.valid) duration = next.raw;
					}}
				/>
				<NumberInput label="Free precision" value="0.12345" step="any" />
				<NumberInput label="Step base" value="0.1" step={0.2} stepButtons={false} />
				<NumberInput label="Read-only seed" value="12345678901234567890" readonly />
				<NumberInput label="Disabled count" value="10" disabled />
				<button type="submit">Submit locally</button>
			</form>
			<div class="actions">
				<button type="button" onclick={() => (width = '2048')}>Observe 2048</button>
				<button
					type="button"
					onclick={() => {
						width = '1024';
						resetKey += 1;
						error = '';
					}}>Reset width</button
				>
				<button type="button" onclick={() => (max = max === 8192 ? 512 : 8192)}
					>Change bounds</button
				>
				<button type="button" onclick={() => (widthStep = widthStep === 16 ? 'any' : 16)}
					>Toggle step policy</button
				>
				<button type="button" onclick={() => (readOnly = !readOnly)}>Toggle read-only</button>
				<button type="button" onclick={() => (disabled = !disabled)}>Toggle disabled</button>
			</div>
			<p>Confirmed width: <span data-testid="owner">{width}</span></p>
			<p>
				Draft events: <span data-testid="draft-count">{drafts}</span> · Commits:
				<span data-testid="commit-count">{commits.length}</span>
				· Submits: <span data-testid="submits">{submits}</span>
			</p>
			<pre data-testid="draft">{JSON.stringify(draft)}</pre>
			<pre data-testid="commit">{JSON.stringify(commits.at(-1))}</pre>
			<pre data-testid="decimal">{JSON.stringify(decimalDraft)}</pre>
			<p data-testid="decimal-commits">{decimalCommits}</p>
			<NumberInput
				label="External form field"
				form="late-form"
				name="late"
				value="12"
				oncommit={() => externalCommits++}
			/>
			<button type="button" onclick={() => (externalForm = true)}>Mount external form</button>
			{#if externalForm}<form id="late-form">
					<button type="reset">Reset external form</button>
				</form>{/if}
			<p data-testid="external-commits">{externalCommits}</p>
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
			max-inline-size: 100%;
			overflow-wrap: anywhere;
			font: inherit;
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem;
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
