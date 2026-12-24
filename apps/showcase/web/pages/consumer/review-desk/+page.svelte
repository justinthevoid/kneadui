<script lang="ts">
	// The ReviewDesk template against a stub host, from the built packages only. `?host=` picks the
	// stub, `?width=`, `?height=` and `?inset=` lay another recorded size over it; `none` is core's
	// plain-web default. `?view=`, `?phase=` and `?saves=` pick the fixture app's state. The rest turn
	// on one template option each: `?hide=save,panel`, `?edges=flush`, `?below=800`, `?fit=fill`,
	// `?panel=300` (resizable; `&fixed` for a width people can't change), and `?with=` any of
	// `tools`, `after`, `top`, `own`, `back`, `links`, `opens`, `rows`, `search` and `finished`.
	import { onMount, untrack } from 'svelte';
	import { Button, TextField, ThemeProvider } from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import type {
		ReviewDeskProps,
		ReviewPhase,
		ReviewPiece,
		ReviewView
	} from '@kneadui/core/templates';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import PhotoReview from '../../../demo/PhotoReview.svelte';
	import { groupsFor } from '../../../demo/review';

	let { url }: { url: URL } = $props();
	// Read once, as the page renders: every variant is a full page load.
	const query = untrack(() => url.searchParams);
	const asked = query.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const size = (name: string) => {
		const px = Number(query.get(name));
		return px > 0 ? { [name]: { kind: 'max' as const, px } } : {};
	};
	const inset = query.get('inset');
	const stub = known(asked)
		? createHostStub(asked, {
				report: {
					...size('width'),
					...size('height'),
					...(inset === null ? {} : { bottomInset: Number(inset) })
				}
			})
		: undefined;
	if (stub) setKneadHost(stub.port);
	const oneOf = <T extends string>(name: string, values: readonly T[], fallback: T): T =>
		values.find((value) => value === query.get(name)) ?? fallback;
	const mode = oneOf('mode', ['light', 'dark'], 'light');
	const motion = oneOf('motion', ['system', 'reduced', 'none'], 'system');
	const view = oneOf<ReviewView>('view', ['list', 'item', 'gallery', 'finished'], 'item');
	const phase = oneOf<ReviewPhase>('phase', ['ready', 'loading', 'empty', 'error'], 'ready');
	const fit = query.get('fit');
	const height = fit === 'content' || fit === 'fill' ? fit : Number(fit) > 0 ? Number(fit) : 'host';

	let ready = $state(false);
	let heard = $state<string[]>([]);
	let review: PhotoReview;

	const using = new Set((query.get('with') ?? '').split(','));
	let hide = $state((query.get('hide')?.split(',') ?? []) as ReviewPiece[]);
	let panelWidth = $state(Number(query.get('panel')));
	let menuOpen = $state(false);
	const options = $derived<Partial<ReviewDeskProps>>({
		hide,
		...(query.get('edges') === 'flush' && { edges: 'flush' }),
		...(query.has('below') && { columnBelow: Number(query.get('below')) }),
		...(panelWidth > 0 && {
			panelSize: { width: panelWidth, min: 292, max: 480 },
			onpanelsize: query.has('fixed')
				? undefined
				: (width, settled) => {
						heard = [...heard, `panel:${width}:${settled ? 'settled' : 'moving'}`];
						if (!query.has('refuse')) panelWidth = width;
					}
		}),
		...(using.has('tools') && { toolsInColumn: true }),
		...(using.has('after') && { toolsAfter }),
		...(using.has('top') && { panelTop }),
		...(using.has('own') && { scrollAnswers: false, answers: ownAnswers }),
		...(using.has('back') && { backHref: '#inbox' }),
		...((using.has('links') || using.has('opens')) && {
			groups: groupsFor('all').map((group) => ({
				...group,
				rows: group.rows.map((row) => ({ ...row, href: `#walk-${row.id}` }))
			})),
			...(using.has('links') && { onopen: undefined })
		}),
		...(using.has('rows') && { rowActions }),
		...(using.has('search') && { search }),
		...(using.has('finished') && { finishedTop })
	});

	onMount(() => {
		// Tests answer for the app's store, and read what the template and the keys asked for.
		Object.assign(window, {
			kneadReview: {
				settle: (state: 'saved' | 'failed' | 'offline') => review.settle(state),
				heard: () => [...heard]
			},
			kneadReviewHide: (pieces: ReviewPiece[]) => (hide = pieces)
		});
		ready = true;
		return () => {
			stub?.close();
			Reflect.deleteProperty(window, 'kneadReview');
			Reflect.deleteProperty(window, 'kneadReviewHide');
		};
	});
</script>

<svelte:head><title>Review desk — Knead UI</title></svelte:head>

{#snippet toolsAfter()}
	{#each ['Reject the batch', 'Download'] as label (label)}
		<Button {label} variant="quiet" onclick={() => (heard = [...heard, label])} />
	{/each}
{/snippet}
{#snippet panelTop()}<h2 class="pinned">Your ratings</h2>{/snippet}
{#snippet ownAnswers()}
	<div class="own">
		<div class="own-scroll">
			{#each { length: 30 }, index (index)}<p>Line {index + 1} of a long form</p>{/each}
		</div>
		<div class="reasons">
			<Button aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>Reasons</Button>
			{#if menuOpen}<div class="reasons-list" data-testid="reasons">Soft, dark, tilted</div>{/if}
		</div>
	</div>
{/snippet}
{#snippet rowActions(id: string)}
	<Button size="sm" label="File" onclick={() => (heard = [...heard, `file:${id}`])} />
{/snippet}
{#snippet search()}<TextField label="Search" value="" />{/snippet}
{#snippet finishedTop()}<p data-testid="finished-top">Eight pictures, one walk</p>{/snippet}

<ThemeProvider {mode} {motion} desk>
	<main
		data-ready={ready}
		dir={query.get('dir') === 'rtl' ? 'rtl' : undefined}
		class:dark-stage={query.get('stage') === 'dark'}
		class:fills={fit === 'fill'}
	>
		<PhotoReview
			bind:this={review}
			{height}
			{phase}
			start={view}
			saves={query.get('saves') === 'held' ? 'held' : 'soon'}
			lookOnly={query.get('ask') === 'nothing'}
			title={query.get('title') ?? undefined}
			{options}
			onheard={(what) => (heard = [...heard, what])}
		/>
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
	/* `fill` takes a height its parent has. */
	.fills {
		block-size: 100dvh;
		min-block-size: 0;
	}
	.pinned {
		margin: 0;
		font-size: 1.1rem;
	}
	.own {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		gap: 8px;
		min-block-size: 0;
	}
	.own-scroll {
		flex: 1 1 auto;
		min-block-size: 0;
		overflow-y: auto;
	}
	.reasons {
		position: relative;
		flex: none;
	}
	/* Wider than the panel and taller than what is over it, so anything that clips would show. */
	.reasons-list {
		position: absolute;
		inset-block-end: calc(100% + 8px);
		inset-inline-end: 0;
		z-index: 3;
		box-sizing: border-box;
		inline-size: 560px;
		max-inline-size: calc(100vw - 64px);
		block-size: 420px;
		padding: 16px;
		border: 1px solid var(--knead-border, GrayText);
		border-radius: 12px;
		background: var(--knead-surface-raised, Canvas);
	}
	/* An app's own backdrop for its media, in either theme. */
	.dark-stage {
		--knead-review-stage: #161617;
	}
</style>
