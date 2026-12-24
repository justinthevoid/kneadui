<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Checkbox as BitsCheckbox } from 'bits-ui';
	import {
		ThemeProvider,
		Dialog,
		Select as RootSelect,
		Switch as RootSwitch,
		Checkbox as RootCheckbox,
		type ThemeMode,
		type Outcome
	} from '@kneadui/core';
	import { Select, type SelectOption } from '@kneadui/core/select';
	import { Switch } from '@kneadui/core/switch';
	import { Checkbox } from '@kneadui/core/checkbox';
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
	const originalOptions: readonly SelectOption[] = [
		{ value: 'h3-image-t2i', label: 'H3 Image' },
		{ value: 'krea-t2i', label: 'Krea 2' },
		{ value: 'moss-caption', label: 'MOSS Image (caption)' },
		{ value: 'moss-layout', label: 'MOSS Image (layout)' },
		{ value: 'ideogram-structured', label: 'Ideogram 4.6 (structured)' },
		{ value: 'retired-route', label: 'Unavailable route', disabled: true }
	];
	let options = $state.raw<readonly SelectOption[]>(originalOptions);
	let model = $state<Outcome<string>>({ status: 'confirmed', value: 'h3-image-t2i' });
	let notifications = $state<Outcome<boolean>>({ status: 'confirmed', value: false });
	let policy = $state<Outcome<boolean | 'mixed'>>({ status: 'confirmed', value: false });
	let mixed = $state<Outcome<boolean | 'mixed'>>({ status: 'confirmed', value: 'mixed' });
	let ready = $state(false);
	let outerGroup = $state<string[]>([]);
	let grouped = $state<Outcome<boolean | 'mixed'>>({ status: 'confirmed', value: true });
	let floatingOff = false;
	let defer = $state(true);
	let decline = $state(false);
	let disabled = $state(false);
	let readOnly = $state(false);
	let fieldsetDisabled = $state(false);
	let history = $state.raw<{ field: string; value: string | boolean | 'mixed' }[]>([]);
	let submits = $state(0);
	let dialogOpen = $state(false);
	let dialogValue = $state<Outcome<string>>({ status: 'confirmed', value: 'h3-image-t2i' });
	let darkValue = $state<Outcome<string>>({ status: 'confirmed', value: 'moss-layout' });
	let noPrevious = $state<Outcome<boolean>>({ status: 'pending', proposed: true });
	let chooseEmpty = $state<Outcome<string>>({ status: 'confirmed', value: '' });
	let knownModel = $derived(model.status === 'confirmed' ? model.value : model.previous);
	let knownSwitch = $derived(
		notifications.status === 'confirmed' ? notifications.value : notifications.previous
	);
	let knownPolicy = $derived(policy.status === 'confirmed' ? policy.value : policy.previous);
	function request<T extends string | boolean>(
		field: string,
		previous: T | undefined,
		proposed: T
	): Outcome<T> {
		history = [...history, { field, value: proposed }];
		if (decline) return { status: 'failed', previous, reason: 'Owner declined the change' };
		return defer
			? { status: 'pending', previous, proposed, message: 'Waiting for owner' }
			: ({ status: 'confirmed', value: proposed } as Outcome<T>);
	}
	function settle<T>(outcome: Outcome<T>, success: boolean): Outcome<T> {
		if (outcome.status !== 'pending') return outcome;
		return success && outcome.proposed !== undefined
			? ({ status: 'confirmed', value: outcome.proposed } as Outcome<T>)
			: { status: 'failed', previous: outcome.previous, reason: 'Owner could not save' };
	}
	function settleAll(success: boolean) {
		model = settle(model, success);
		notifications = settle(notifications, success);
		policy = settle(policy, success);
	}
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Settings fields — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<ThemeProvider {mode} motion="none">
		<section class="example" aria-label="Settings examples">
			<h1>Workbench settings</h1>
			<p data-testid="same-parts">
				{RootSelect === Select && RootSwitch === Switch && RootCheckbox === Checkbox}
			</p>
			<form
				onsubmit={(e) => {
					e.preventDefault();
					submits += 1;
				}}
			>
				<fieldset disabled={fieldsetDisabled}>
					<legend>Owner settings</legend>
					<Select
						label="Generation model"
						id="generation-model"
						{options}
						outcome={model}
						required
						description="Choose the model route."
						{disabled}
						readonly={readOnly}
						onchange={(next) => (model = request('model', knownModel, next))}
					/>
					<Switch
						label="Notifications"
						id="notifications"
						outcome={notifications}
						description="Only confirmed settings are active."
						{disabled}
						readonly={readOnly}
						onchange={(next) => (notifications = request('notifications', knownSwitch, next))}
					/>
					<Checkbox
						label="Hold layouts with intersecting text"
						id="layout-policy"
						outcome={policy}
						{disabled}
						readonly={readOnly}
						onchange={(next) => (policy = request('policy', knownPolicy, next))}
					/>
				</fieldset>
				<BitsCheckbox.Group name="external-group-rejected" required value={[]}
					><BitsCheckbox.GroupLabel>External declined changes</BitsCheckbox.GroupLabel>
					<Checkbox
						label="Independent checked setting"
						outcome={{ status: 'confirmed', value: true }}
						onchange={(next) => (history = [...history, { field: 'independent', value: next }])}
					/>
				</BitsCheckbox.Group>
				<Checkbox
					label="Review selection"
					outcome={mixed}
					onchange={(next) => {
						history = [...history, { field: 'mixed', value: next }];
						mixed = { status: 'confirmed', value: next };
					}}
				/>
				<Switch
					label="Unknown notifications"
					outcome={noPrevious}
					onchange={(next) => (history = [...history, { field: 'unknown', value: next }])}
				/>
				<Select
					label="Optional model"
					{options}
					outcome={chooseEmpty}
					placeholder="Choose model"
					onchange={(next) => (chooseEmpty = { status: 'confirmed', value: next })}
				/>
				<Select
					label="Retired model"
					{options}
					outcome={{ status: 'confirmed', value: 'old-model-id' }}
					onchange={() => {}}
				/>
				<BitsCheckbox.Group name="external-group" required bind:value={outerGroup}>
					<BitsCheckbox.GroupLabel>External group</BitsCheckbox.GroupLabel>
					<Checkbox
						label="Independent grouped policy"
						outcome={grouped}
						onchange={(next) => {
							history = [...history, { field: 'grouped', value: next }];
							grouped = { status: 'confirmed', value: next };
						}}
					/>
				</BitsCheckbox.Group>
				<p data-testid="outer-group">{JSON.stringify(outerGroup)}</p>
				<button type="submit">Submit locally</button>
			</form>
			<fieldset disabled data-testid="move-disabled-fieldset">
				<legend>Move source</legend>
				<div data-testid="move-select">
					<Select
						label="Moved model"
						{options}
						outcome={{ status: 'confirmed', value: 'h3-image-t2i' }}
						onchange={(next) => (history = [...history, { field: 'moved', value: next }])}
					/>
				</div>
			</fieldset>
			<div data-testid="move-destination"></div>
			<button
				type="button"
				onclick={() => (options = options.filter((option) => option.value !== 'krea-t2i'))}
				>Remove Krea option</button
			>
			<div class="actions">
				<button
					type="button"
					onclick={() => {
						floatingOff = !floatingOff;
						stub?.setCapabilities({ floatingPanels: !floatingOff });
					}}>Toggle floating panels</button
				>
				<button type="button" onclick={() => (options = options.map((option) => ({ ...option })))}
					>Clone model options</button
				>
				<button
					type="button"
					onclick={() =>
						(options = options.filter((option) => option.value !== 'ideogram-structured'))}
					>Remove highlighted model</button
				>
				<button
					type="button"
					onclick={() =>
						(options = options.map((option) =>
							option.value === 'moss-layout' ? { ...option, disabled: true } : option
						))}>Disable highlighted model</button
				>
				<button type="button" onclick={() => (options = [])}>Clear model options</button>
				<button type="button" onclick={() => (options = originalOptions)}
					>Restore model options</button
				>
				<button
					type="button"
					onclick={() =>
						(options = [
							originalOptions[0],
							{ value: 'disabled-beta', label: 'Beta', disabled: true },
							{ value: 'enabled-beta', label: 'Beta' }
						])}>Use duplicate labels</button
				>
				<button type="button" onclick={() => settleAll(true)}>Confirm pending</button>
				<button type="button" onclick={() => settleAll(false)}>Reject pending</button>
				<button type="button" onclick={() => (defer = !defer)}>Toggle local draft mode</button>
				<button type="button" onclick={() => (decline = !decline)}>Toggle owner decline</button>
				<button type="button" onclick={() => (disabled = !disabled)}>Toggle disabled</button>
				<button type="button" onclick={() => (readOnly = !readOnly)}>Toggle read-only</button>
				<button type="button" onclick={() => (fieldsetDisabled = !fieldsetDisabled)}
					>Toggle fieldset disabled</button
				>
				<button
					type="button"
					onclick={() => {
						model = { status: 'confirmed', value: 'moss-layout' };
						notifications = { status: 'confirmed', value: true };
						policy = { status: 'confirmed', value: false };
					}}>Observe owner values</button
				>
				<button type="button" onclick={() => (noPrevious = { status: 'confirmed', value: true })}
					>Observe unknown setting</button
				>
				<button type="button" onclick={() => (dialogOpen = true)}>Open modal settings</button>
			</div>
			<p>
				Intent count: <span data-testid="intents">{history.length}</span> · Local submits:
				<span data-testid="submits">{submits}</span>
			</p>
			<pre data-testid="last-intent">{JSON.stringify(history.at(-1))}</pre>
			<pre data-testid="observed">{JSON.stringify({
					model: knownModel,
					notifications: knownSwitch,
					policy: knownPolicy
				})}</pre>
			<ThemeProvider mode="dark" motion="none"
				><div class="nested-surface">
					<Select
						label="Nested model"
						{options}
						outcome={darkValue}
						onchange={(next) => (darkValue = { status: 'confirmed', value: next })}
					/>
				</div></ThemeProvider
			>
			<Dialog title="Modal settings" bind:open={dialogOpen}>
				<Select
					label="Modal model"
					{options}
					outcome={dialogValue}
					onchange={(next) => (dialogValue = { status: 'confirmed', value: next })}
				/>
			</Dialog>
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
		form,
		fieldset {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			gap: 1rem;
			min-inline-size: 0;
		}
		fieldset {
			border: 1px solid var(--knead-border);
			border-radius: var(--knead-radius-element);
			margin: 0;
			padding: var(--knead-space-2, 0.5rem);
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
			font: inherit;
			overflow-wrap: anywhere;
		}
		.nested-surface {
			background: var(--knead-surface-desk);
			padding: var(--knead-space-2);
			border-radius: var(--knead-radius-element);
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
