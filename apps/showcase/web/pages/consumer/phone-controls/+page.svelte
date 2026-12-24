<script lang="ts">
	// The parts as a phone app uses them: touch density by default, the app's own
	// labels, buttons and file status, and a dense settings form.
	import { onMount, untrack } from 'svelte';
	import {
		Button,
		Checkbox,
		FileInput,
		NumberInput,
		Popover,
		SegmentedControl,
		Select,
		Switch,
		TextArea,
		TextField,
		ThemeProvider,
		type FileInputSelection,
		type KneadDensity,
		type Outcome
	} from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import Copy from '@lucide/svelte/icons/copy';
	import Info from '@lucide/svelte/icons/info';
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
	const densities: KneadDensity[] = ['comfortable', 'compact', 'touch'];
	const density = densities.find((name) => name === params.get('density')) ?? 'touch';

	let ready = $state(false);
	let range = $state('7');
	let query = $state('dusk');
	let page = $state('work');
	let favourite = $state(false);
	let failing = $state(false);
	const error = $derived(failing ? 'Use a shorter value.' : undefined);
	let title = $state('Morning light');
	let owned = $state(false);

	let grid = $state<Outcome<boolean | 'mixed'>>({ status: 'confirmed', value: false });
	let keep = $state<Outcome<boolean | 'mixed'>>({ status: 'confirmed', value: true });

	const sizes = [
		{ value: 'small', label: 'Small' },
		{ value: 'large', label: 'Large' }
	];

	let photo = $state<FileInput>();
	let photoName = $state('');
	let replaced = $state('');
	let photoLocked = $state(false);
	function choosePhoto(selection: FileInputSelection) {
		photoName = selection.files[0].name;
		replaced = selection.replaceId ?? '';
	}

	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Phone controls — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<ThemeProvider {mode} {density} motion="none">
		<div class="example">
			<h1>Phone controls</h1>

			<section data-testid="targets" aria-label="Targets">
				<SegmentedControl
					label="Range"
					bind:value={range}
					options={[
						{ value: '1', label: '1' },
						{ value: '7', label: '7' },
						{ value: '30', label: '30' }
					]}
				/>
				<SegmentedControl label="Small range" size="sm" options={sizes} value="small" />
				<TextField label="Search prints" variant="search" bind:value={query} />
				<div class="heading">
					<span>Canvas size</span>
					<Popover label="About canvas size" variant="quiet" align="end" iconOnly icon={Info}>
						<p>The larger size takes longer.</p>
					</Popover>
					<Popover label="About the grid" size="sm" iconOnly>
						{#snippet trigger()}<Info aria-hidden="true" size={17} />{/snippet}
						<p>The grid is a guide.</p>
					</Popover>
					<Popover label="Copy options" icon={Copy}><p>Choose what to copy.</p></Popover>
				</div>
			</section>

			<section data-testid="selected" aria-label="Selected buttons">
				{#each ['secondary', 'ghost', 'quiet', 'primary', 'danger'] as const as variant (variant)}
					<div class="heading">
						<Button {variant} aria-pressed={false}>{variant} off</Button>
						<Button {variant} aria-pressed={true}>{variant} on</Button>
					</div>
				{/each}
				<Button aria-pressed={true} disabled>unavailable on</Button>
				<Button
					variant="quiet"
					iconOnly
					icon={Copy}
					label="Favourite"
					aria-pressed={favourite}
					onclick={() => (favourite = !favourite)}
				/>
				<nav aria-label="Pages" class="heading">
					{#each ['work', 'queue'] as name (name)}
						<Button
							variant="quiet"
							aria-current={page === name ? 'page' : undefined}
							onclick={() => (page = name)}>{name}</Button
						>
					{/each}
				</nav>
			</section>

			<section data-testid="errors" aria-label="Errors">
				<Button onclick={() => (failing = !failing)}>Toggle errors</Button>
				<TextField label="Title" bind:value={title} {error} />
				<TextArea label="Prompt" value="Soft light" rows={2} {error} />
				<NumberInput label="Width" value="1024" {error} />
				<Select
					label="Size"
					options={sizes}
					outcome={{ status: 'confirmed', value: 'small' }}
					onchange={() => {}}
					{error}
				/>
				<Button onclick={() => (owned = !owned)}>Toggle own error</Button>
				<TextField label="Seed" value="abc" aria-invalid={owned} />
			</section>

			<section data-testid="compact" aria-label="Compact checkboxes">
				<Checkbox
					layout="inline"
					label="Show the grid"
					description="Only while you edit."
					outcome={grid}
					onchange={(value) =>
						(grid = {
							status: 'pending',
							previous: grid.status === 'confirmed' ? grid.value : grid.previous,
							proposed: value
						})}
				/>
				<Button onclick={() => (grid = { status: 'confirmed', value: true })}
					>Confirm the grid</Button
				>
				<Checkbox
					layout="inline"
					hideState={false}
					label="Keep matching sizes together, even when a long label wraps on to a second line"
					onLabel="Together"
					offLabel="Apart"
					outcome={keep}
					onchange={(value) => (keep = { status: 'confirmed', value: value })}
				/>
				<Checkbox layout="inline" label="Unknown" outcome={{ status: 'pending' }} />
				<Checkbox
					layout="inline"
					label="Locked"
					outcome={{ status: 'confirmed', value: true }}
					disabled
				/>
				<Checkbox
					layout="inline"
					label="Agree"
					required
					{error}
					outcome={{ status: 'confirmed', value: false }}
					onchange={() => {}}
				/>
				<Checkbox
					label="Framed"
					onLabel="Kept"
					offLabel="Dropped"
					outcome={keep}
					onchange={(value) => (keep = { status: 'confirmed', value: value })}
				/>
				<Checkbox
					label="Framed, no state"
					hideState
					outcome={{ status: 'confirmed', value: true }}
				/>
			</section>

			<section data-testid="labelled" aria-label="Named by the app">
				<label id="app-text" for="own-text">App title</label>
				<TextField id="own-text" label="App title" labelledBy="app-text" required />
				<label id="app-area" for="own-area">App prompt</label>
				<TextArea id="own-area" label="App prompt" labelledBy="app-area" />
				<label id="app-number" for="own-number">App width</label>
				<NumberInput
					id="own-number"
					label="App width"
					labelledBy="app-number"
					stepButtons={false}
				/>
				<label id="app-select" for="own-select">App size</label>
				<Select
					id="own-select"
					label="App size"
					labelledBy="app-select"
					options={sizes}
					outcome={{ status: 'confirmed', value: 'small' }}
					onchange={() => {}}
				/>
				<label id="app-switch" for="own-switch">App alerts</label>
				<Switch
					id="own-switch"
					label="App alerts"
					labelledBy="app-switch"
					outcome={{ status: 'confirmed', value: true }}
					onchange={() => {}}
				/>
				<label id="app-check" for="own-check">App grid</label>
				<Checkbox
					id="own-check"
					label="App grid"
					labelledBy="app-check"
					layout="inline"
					outcome={{ status: 'confirmed', value: true }}
					onchange={() => {}}
				/>
				<span id="app-unknown">App sync</span>
				<Switch label="App sync" labelledBy="app-unknown" outcome={{ status: 'pending' }} />
				<label id="app-file" for="own-file">App file</label>
				<FileInput id="own-file" label="App file" labelledBy="app-file" onfiles={() => {}} />
				<TextField label="Fallback name" labelledBy="not-on-the-page" />
			</section>

			<section data-testid="file" aria-label="App file button">
				<label id="photo-label" for="photo">Photo</label>
				<FileInput
					bind:this={photo}
					id="photo"
					label="Photo"
					labelledBy="photo-label"
					aria-describedby="photo-status"
					accept="image/*"
					required
					hidePicker
					hideSelection
					disabled={photoLocked}
					onfiles={choosePhoto}
				/>
				<p id="photo-status">{photoName ? 'Using ' + photoName : 'The studio photo is in use'}</p>
				<p data-testid="replaced">{replaced}</p>
				<div class="heading">
					<Button onclick={() => photo?.open()}>Choose photo</Button>
					<Button onclick={() => photo?.open('photo-1')}>Replace photo</Button>
					<Button onclick={() => (photoLocked = !photoLocked)}>Lock photo</Button>
				</div>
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
		section {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			justify-items: stretch;
			gap: 1rem;
			min-inline-size: 0;
		}
		.example {
			padding: 1rem;
			color: var(--knead-text);
			background: var(--knead-surface-resting);
		}
		h1,
		p {
			margin: 0;
			overflow-wrap: anywhere;
		}
		.heading {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
		}
	}
</style>
