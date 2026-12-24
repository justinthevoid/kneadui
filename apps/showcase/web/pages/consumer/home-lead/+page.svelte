<script lang="ts">
	// A busy home against a stub host, from the built packages only: the lead with a second list by
	// its heading, cards that carry their project and four quiet actions, and the running-work pill
	// in each of its states. `?host=`, `?width=`, `?height=` and `?inset=` size the stub;
	// `?running=` picks what runs, `?column=plain` and `?least=` how the lead behaves in one column, and
	// `?second=off` leaves out the list by the heading. Everything here is invented.
	import { onMount, untrack } from 'svelte';
	import { Button, Card, ThemeProvider } from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import { LiveActivity, type ActivityRecord } from '@kneadui/core/live-activity';
	import { Home, HomeLead } from '@kneadui/core/templates';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import HomeWidget from '../../../demo/HomeWidget.svelte';
	import { homeDefaults, homeWidgets } from '../../../demo/widget-board-home';

	let { url }: { url: URL } = $props();
	const query = untrack(() => url.searchParams);
	const asked = query.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const size = (name: string) => {
		const px = Number(query.get(name));
		return px > 0 ? { [name]: { kind: 'max' as const, px } } : {};
	};
	const stub = known(asked)
		? createHostStub(asked, {
				report: {
					...size('width'),
					...size('height'),
					...(query.get('inset') === null ? {} : { bottomInset: Number(query.get('inset')) })
				}
			})
		: undefined;
	if (stub) setKneadHost(stub.port);
	const mode = query.get('mode') === 'dark' ? 'dark' : 'light';
	const motion = query.get('motion') === 'none' ? 'none' : 'system';

	interface Task {
		readonly id: string;
		readonly project?: { readonly hue: string; readonly name: string };
		readonly level: 'now' | 'call' | 'watch';
		readonly title: string;
		readonly since: string;
		readonly body: string;
		readonly actions: readonly string[];
	}
	const rest = ['Handled', 'Snooze', 'Look into this', 'Add to chat'] as const;
	const harbor = { hue: 'harbor', name: 'Harbor' };
	const lantern = { hue: 'lantern', name: 'Lantern' };
	const tasks: readonly Task[] = [
		{
			id: 'cover',
			project: lantern,
			level: 'call',
			title: 'Pick a cover for issue 12',
			since: 'Since 7:15 AM',
			body: 'Two drafts are ready.',
			actions: rest
		},
		{
			id: 'payout',
			project: harbor,
			level: 'now',
			title: 'A payout to Harbor was returned',
			since: 'Since 8:03 AM',
			body: 'The bank account on file has closed. Add another before Friday.',
			actions: ['Retry payout', ...rest]
		},
		...['Pier', 'Mill', 'Attic', 'Depot', 'Orchard'].map((name): Task => ({
			id: name.toLowerCase(),
			project: { hue: 'harbor', name },
			level: 'watch',
			title: `${name} is slower than usual`,
			since: 'Since 6:40 AM',
			body: 'Up from 0.3 to 0.9 seconds.',
			actions: rest
		})),
		{
			id: 'login',
			level: 'now',
			title: 'A sign-in needs a yes',
			since: 'Since 8:41 AM',
			body: 'From a new laptop.',
			actions: ['Approve', 'Not now']
		}
	];
	const levels = {
		now: { tone: 'danger', label: 'Needs you now' },
		call: { tone: 'info', label: 'Your call' },
		watch: { tone: 'warning', label: 'Worth watching' }
	} as const;

	const job: ActivityRecord = {
		id: 'covers',
		who: 'Lantern',
		what: 'Drawing the covers for issue 12',
		startedAt: 2,
		outcome: { status: 'pending' },
		progress: { done: 14, total: 40 }
	};
	const search: ActivityRecord = {
		id: 'search',
		who: 'Orchard',
		what: 'Looking into slow search',
		startedAt: 3,
		outcome: { status: 'pending' }
	};
	const running: Record<string, readonly ActivityRecord[]> = {
		none: [],
		counted: [job],
		unmeasured: [search],
		two: [search, job],
		'two-counted': [{ ...job, startedAt: 4 }, search],
		long: [
			{
				...job,
				startedAt: 4,
				who: 'The Lantern publishing workshop',
				what: 'Drawing every cover for the winter issues, twice over',
				progress: { done: 1400, total: 4000 }
			},
			search
		],
		awaiting: [{ ...job, progress: { done: 40, total: 40 } }],
		failed: [{ ...job, outcome: { status: 'failed', reason: 'The printer is offline.' } }],
		done: [{ ...job, outcome: { status: 'confirmed', message: '40 covers' } }]
	};
	const records = running[query.get('running') ?? 'two-counted'] ?? [];

	const plain = query.get('column') === 'plain';
	const atLeast = Number(query.get('least') ?? 3);
	let ready = $state(false);
	let openTile = $state<string | null>(null);
	let editing = $state(false);
	let gone = $state.raw<readonly string[]>([]);
	let pressed = $state('');
	const items = $derived(tasks.filter((task) => !gone.includes(task.id)));

	onMount(() => {
		Object.assign(window, {
			kneadHostStub: stub,
			kneadDesk: {
				edit: (on: boolean) => (editing = on),
				drop: (...ids: string[]) => (gone = ids)
			}
		});
		ready = true;
		return () => {
			stub?.close();
			Reflect.deleteProperty(window, 'kneadHostStub');
			Reflect.deleteProperty(window, 'kneadDesk');
		};
	});
</script>

<svelte:head><title>A busy home — Knead UI</title></svelte:head>

{#snippet card(task: Task)}
	<div class="task">
		<Card
			headingLevel={3}
			title={task.title}
			tone={levels[task.level].tone}
			toneLabel={levels[task.level].label}
			tint={task.level === 'now' ? 'card' : 'none'}
			elevation={task.level === 'now' ? 'raised' : 'resting'}
			hue={task.project?.hue}
			hueLabel={task.project?.name}
			headerLayout="stacked"
			meta={task.since}
		>
			<p>{task.body}</p>
			{#snippet actions()}
				{#each task.actions as action (action)}
					<Button
						size="sm"
						variant={rest.some((quiet) => quiet === action) ? 'quiet' : 'primary'}
						onclick={() => (pressed = `${task.id}: ${action}`)}>{action}</Button
					>
				{/each}
			{/snippet}
		</Card>
	</div>
{/snippet}

{#snippet handled()}
	<Button size="sm" variant="quiet" onclick={() => (openTile = 'handled')}
		>Handled and snoozed 2</Button
	>
{/snippet}

<ThemeProvider
	{mode}
	{motion}
	desk
	hues={{
		harbor: { light: '#c2491d', dark: '#f0803c' },
		lantern: { light: '#7a4bc2', dark: '#b79bf0' }
	}}
>
	<main data-ready={ready}>
		<Home
			eyebrow="Example studio"
			title="Tuesday, March 3"
			headline="Rain from 1 PM and four things on today."
			widgets={homeWidgets}
			defaults={homeDefaults}
			leadLabel="Needs you"
			extras={[
				{ id: 'needs', label: 'Needs you' },
				{ id: 'handled', label: 'Handled and snoozed' }
			]}
			onlayout={() => {}}
			bind:editing
			bind:openTile
		>
			{#snippet activity()}<LiveActivity {records} label="Running now" />{/snippet}
			{#snippet actions()}Updated 9:30 AM{/snippet}
			{#snippet lead({ folded })}
				<HomeLead
					title="Needs you"
					{items}
					item={card}
					summary="2 need you now"
					{folded}
					action={query.get('second') === 'off' ? undefined : handled}
					pinned={plain ? undefined : (task) => task.level === 'now'}
					atLeast={plain ? undefined : atLeast}
					onmore={() => (openTile = 'needs')}
				/>
			{/snippet}
			{#snippet widget(item, size)}<HomeWidget id={item.id} {size} />{/snippet}
			{#snippet detail(id)}
				{#if id === 'needs'}
					<div class="list">
						{#each items as task (task.id)}{@render card(task)}{/each}
					</div>
				{:else if id === 'handled'}
					<p>Two things, both from this morning.</p>
				{:else}
					<p>Nothing new here.</p>
				{/if}
			{/snippet}
		</Home>
		<p class="said" role="status" data-field="pressed">{pressed}</p>
	</main>
</ThemeProvider>

<style>
	:global(html),
	:global(body) {
		margin: 0;
	}
	main {
		min-block-size: 100dvh;
	}
	.task p {
		margin: 0;
		color: var(--knead-text-secondary, inherit);
	}
	.list {
		display: grid;
		gap: 12px;
	}
	.said {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
