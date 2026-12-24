<script lang="ts" module>
	export type MediaComparisonState = 'ready' | 'loading' | 'missing' | 'error';
</script>

<script lang="ts">
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import MediaFrame, { validMediaRatio } from './MediaFrame.svelte';
	import SegmentedControl from './SegmentedControl.svelte';
	import Slider from './Slider.svelte';

	interface Props {
		reference: Snippet;
		candidate: Snippet;
		/** Explicit permission for two aligned, ready, static renderings. Never inferred. */
		aligned?: boolean;
		referenceLabel?: string;
		candidateLabel?: string;
		label?: string;
		description?: string;
		referenceRatio?: number;
		candidateRatio?: number;
		referenceState?: MediaComparisonState;
		candidateState?: MediaComparisonState;
		/** Change when the owning source pair changes, even if alignment remains true. */
		resetKey?: string | number;
		class?: string;
	}

	let {
		reference,
		candidate,
		aligned = false,
		referenceLabel = 'Reference',
		candidateLabel = 'Candidate',
		label = 'Media comparison',
		description,
		referenceRatio = 16 / 9,
		candidateRatio,
		referenceState = 'ready',
		candidateState = 'ready',
		resetKey,
		class: className = ''
	}: Props = $props();

	const options = [
		{ value: 'side', label: 'Side by side' },
		{ value: 'wipe', label: 'Wipe' }
	] as const;
	let otherRatio = $derived(candidateRatio ?? referenceRatio);
	let canWipe = $derived(
		aligned === true &&
			referenceState === 'ready' &&
			candidateState === 'ready' &&
			validMediaRatio(referenceRatio) &&
			validMediaRatio(otherRatio) &&
			referenceRatio === otherRatio
	);
	let selection = $state.raw<{ key: string | number | undefined; ratio: number } | null>(null);
	let wipe = $derived(
		canWipe &&
			selection !== null &&
			Object.is(selection.key, resetKey) &&
			selection.ratio === referenceRatio
	);
	let reveal = $state(50);
	let preview = $state<number | undefined>();
	let shown = $derived(wipe ? (preview ?? reveal) : 50);
	const comparisonId = $props.id();
	const detachedForm = 'knead-local-comparison-' + comparisonId;
	let hydrated = $state(false);
	onMount(() => {
		hydrated = true;
	});
	let root: HTMLElement | undefined = $state();
	let layoutControls: HTMLDivElement | undefined = $state();
	let revealControls: HTMLDivElement | undefined = $state();

	function activeElement() {
		return (root?.getRootNode() as Document | ShadowRoot | undefined)?.activeElement;
	}
	function recoverFocus(includeLayout = false, includeMedia = false) {
		const focused = activeElement();
		if (
			focused &&
			(revealControls?.contains(focused) ||
				(includeLayout && layoutControls?.contains(focused)) ||
				(includeMedia && root?.querySelector('.bed')?.contains(focused)))
		) {
			layoutControls?.focus();
			// The layout is about to change height, and Safari doesn't keep what has focus in place.
			void tick().then(() => {
				if (layoutControls && activeElement() === layoutControls)
					layoutControls.scrollIntoView({ block: 'nearest', behavior: 'instant' });
			});
		}
	}
	// The integrated controls are native inputs. Comparison choices and reveal are local
	// presentation only; give their inputs no enclosing form owner.
	function detachLocalControls(node: HTMLDivElement) {
		for (const input of node.querySelectorAll<HTMLInputElement>(
			'input[type="radio"], input[type="range"]'
		)) {
			input.setAttribute('form', detachedForm);
		}
	}
	function resetReveal() {
		preview = undefined;
		reveal = 50;
	}
	function selectView(next: string) {
		if (next === 'wipe' && canWipe) {
			recoverFocus(false, true);
			resetReveal();
			selection = { key: resetKey, ratio: referenceRatio };
		} else if (next === 'side') {
			recoverFocus();
			selection = null;
			resetReveal();
		}
	}
	function previewReveal(value: number) {
		if (wipe) preview = value;
	}
	function commitReveal(value: number) {
		if (wipe) reveal = value;
		preview = undefined;
	}
	function cancelReveal() {
		preview = undefined;
	}

	// This invalidates permission, not derived presentation. Restore focus before a control
	// is removed, only if that control actually had focus; never steal external focus.
	$effect.pre(() => {
		const permitted = canWipe;
		const key = resetKey;
		const ratio = referenceRatio;
		untrack(() => {
			const invalid =
				selection !== null &&
				(!permitted || !Object.is(selection.key, key) || selection.ratio !== ratio);
			if (!permitted || invalid) {
				recoverFocus(!permitted);
				if (invalid) {
					selection = null;
					resetReveal();
				}
			}
		});
	});
</script>

<section
	bind:this={root}
	class={['knead-media-comparison', className]}
	data-knead="media-comparison"
	data-view={wipe ? 'wipe' : 'side'}
	aria-label={label}
>
	<div
		class="layout-controls"
		data-comparison-layout
		role="group"
		aria-label="Comparison layout controls"
		tabindex="-1"
		bind:this={layoutControls}
	>
		{#if hydrated && canWipe}
			<div use:detachLocalControls>
				<SegmentedControl
					label="Comparison layout"
					{options}
					value={wipe ? 'wipe' : 'side'}
					onchange={selectView}
				/>
			</div>
		{:else if canWipe}
			<p class="explanation">Side by side</p>
		{:else}
			<p class="explanation">Side by side · aligned, ready media required for wipe</p>
		{/if}
	</div>
	<div class="bed" style:--reveal={shown + '%'}>
		<figure class="reference" aria-hidden={wipe || undefined}>
			<div inert={wipe}>
				<MediaFrame ratio={referenceRatio} children={reference} />
			</div>
			<figcaption>{referenceLabel}</figcaption>
		</figure>
		<figure class="candidate" aria-hidden={wipe || undefined}>
			<div inert={wipe}>
				<MediaFrame ratio={otherRatio} children={candidate} />
			</div>
			<figcaption>{candidateLabel}</figcaption>
		</figure>
		{#if wipe && shown > 0 && shown < 100}
			<span class="separator" aria-hidden="true"></span>
		{/if}
	</div>
	{#if wipe}
		<div class="reveal-controls" bind:this={revealControls} use:detachLocalControls>
			<p class="explanation">{candidateLabel}: {shown}% · {referenceLabel}: {100 - shown}%</p>
			<Slider
				label="Comparison reveal"
				value={reveal}
				min={0}
				max={100}
				step={1}
				{resetKey}
				formatValue={(value) => value + '% ' + candidateLabel}
				onpreview={previewReveal}
				oncommit={commitReveal}
				oncancel={cancelReveal}
			/>
		</div>
	{/if}
	{#if description}<p class="explanation">{description}</p>{/if}
</section>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-media-comparison {
			display: grid;
			gap: var(--knead-space-3, 0.75rem);
			min-inline-size: 0;
			container: knead-media-comparison / inline-size;
		}
		.layout-controls:focus {
			outline: 2px solid var(--knead-focus, Highlight);
			outline-offset: 2px;
			border-radius: var(--knead-radius-inner);
		}
		.bed {
			position: relative;
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--knead-space-2, 0.5rem);
			align-items: start;
			min-inline-size: 0;
		}
		figure {
			display: grid;
			gap: var(--knead-space-2, 0.5rem);
			margin: 0;
			min-inline-size: 0;
		}
		figure > div {
			min-inline-size: 0;
		}
		figcaption,
		.explanation {
			margin: 0;
			color: var(--knead-text-secondary, CanvasText);
			font-size: var(--knead-type-label-size, 0.8rem);
			overflow-wrap: anywhere;
		}
		figcaption {
			text-align: center;
		}
		[data-view='wipe'] .bed {
			isolation: isolate;
			overflow: clip;
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}
		[data-view='wipe'] figure {
			grid-area: 1 / 1;
			isolation: isolate;
		}
		[data-view='wipe'] .reference {
			z-index: 0;
		}
		[data-view='wipe'] figcaption {
			display: none;
		}
		[data-view='wipe'] .candidate {
			z-index: 1;
			justify-self: start;
			justify-items: start;
			inline-size: var(--reveal);
			grid-template-columns: minmax(0, 1fr);
			overflow: clip;
		}
		[data-view='wipe'] .candidate > div {
			/* The clipped window changes width, not the media. Logical start follows
			   computed direction, including a CSS-only RTL host. */
			inline-size: 100cqi;
		}
		.separator {
			position: absolute;
			z-index: 2;
			box-sizing: border-box;
			inset-block: 0;
			inset-inline-start: clamp(0px, calc(var(--reveal) - 1px), calc(100% - 2px));
			inline-size: 2px;
			background: white;
			box-shadow: 0 0 1px 1px black;
			pointer-events: none;
		}
		.reveal-controls {
			display: grid;
			gap: var(--knead-space-2, 0.5rem);
		}
		@container knead-media-comparison (max-width: 26rem) {
			.bed {
				grid-template-columns: minmax(0, 1fr);
			}
		}
		@media (forced-colors: active) {
			.separator {
				background: CanvasText;
				box-shadow: none;
				border-inline-start: 1px solid Canvas;
			}
		}
	}
</style>
