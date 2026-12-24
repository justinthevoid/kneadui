<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { KneadCardTint, KneadElevation, KneadHue, KneadTone } from '../types.js';

	/** Card's props; other attributes land on its `<section>`, under Card's own. */
	export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title' | 'children'> {
		title: string;
		/** Status tone. Its meaning is always also carried by text: the badge, or the tone label. */
		tone?: KneadTone;
		/**
		 * Where the tone's tint goes: `header` (default) tints the header, `card` fills the whole card
		 * and its border, `none` leaves the card plain, so only the edge and the label carry the tone.
		 */
		tint?: KneadCardTint;
		/** Project hue name, resolved from `--knead-hue-<name>` or the starter default. */
		hue?: KneadHue;
		/** Project name shown beside the hue dot and used as its accessible name, e.g. "Garden". */
		hueLabel?: string;
		/**
		 * `inline` (default) keeps the project, the title and the tone's words on one line. `stacked`
		 * sets the project over the title with the tone's words at the end of its line, and an untinted
		 * header sits close to the body.
		 */
		headerLayout?: 'inline' | 'stacked';
		/** Heading level for the title. Default 2. */
		headingLevel?: 2 | 3 | 4 | 5 | 6;
		elevation?: KneadElevation;
		/** Secondary text such as "Last updated 9:41 AM". */
		meta?: string;
		/** Visible words for the tone when no badge is supplied. Defaults to English. */
		toneLabel?: string;
		children: Snippet;
		actions?: Snippet;
		/** Replaces the default tone label; its text must carry the tone's meaning. */
		badge?: Snippet;
		/** The rendered `<section>`, bindable. */
		ref?: HTMLElement | null;
	}
</script>

<script lang="ts">
	import { isHueName } from '../internal/hues.js';

	const defaultToneLabels: Record<KneadTone, string> = {
		neutral: '',
		info: 'Info',
		success: 'Good',
		warning: 'Warning',
		danger: 'Problem',
		stale: 'Out of date'
	};

	let {
		title,
		tone = 'neutral',
		tint = 'header',
		hue,
		hueLabel,
		headerLayout = 'inline',
		headingLevel = 2,
		elevation = 'raised',
		meta,
		toneLabel,
		children,
		actions,
		badge,
		class: className,
		ref = $bindable(null),
		...rest
	}: CardProps = $props();

	const uid = $props.id();
	let label = $derived(toneLabel ?? defaultToneLabels[tone] ?? '');
	let headingTag = $derived(`h${Math.min(6, Math.max(2, Math.trunc(headingLevel) || 2))}`);
	let hueColor = $derived(
		hue && isHueName(hue)
			? `var(--knead-hue-${hue}, var(--knead-starter-hue-${hue}, var(--knead-text-secondary, var(--knead-text-muted))))`
			: undefined
	);
	// Without a project there is no line above the title, so the title keeps the tone's words.
	let above = $derived(headerLayout === 'stacked' && hueColor !== undefined);
</script>

{#snippet project()}
	{#if hueLabel}
		<span class="hue" data-part="hue" role="img" aria-label={hueLabel}></span>
		<span class="hue-label" aria-hidden="true">{hueLabel}</span>
	{:else}
		<span class="hue" data-part="hue" aria-hidden="true"></span>
	{/if}
{/snippet}
{#snippet heading()}
	<svelte:element this={headingTag} id={`${uid}-title`} class="title">{title}</svelte:element>
{/snippet}

<section
	{...rest}
	bind:this={ref}
	class={className}
	aria-labelledby={`${uid}-title`}
	data-knead="card"
	data-tone={tone}
	data-tint={tint}
	data-elevation={elevation}
	data-header-layout={headerLayout}
	data-hue={hueColor ? hue : undefined}
	style:--card-hue={hueColor}
>
	<header data-part="header">
		<div class="heading" class:project={above}>
			{#if hueColor}{@render project()}{/if}
			{#if !above}{@render heading()}{/if}
		</div>
		{#if badge}
			<div class="badge">{@render badge()}</div>
		{:else if label}
			<span class="tone-label">{label}</span>
		{/if}
		{#if above}<div class="heading own-line">{@render heading()}</div>{/if}
		{#if meta}<p class="meta">{meta}</p>{/if}
	</header>
	<div class="body">{@render children()}</div>
	{#if actions}<footer>{@render actions()}</footer>{/if}
</section>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		section {
			--card-edge: var(--knead-tone-neutral-edge, #857c72);
			--card-tint: var(--knead-tone-neutral-surface, #f2eee8);
			--card-tone-text: var(--knead-tone-neutral-text, #4f483f);
			--card-tone-border: var(--knead-tone-neutral-border, var(--knead-border, #d2cbc0));
			/* The card's layer: its surface, its sheen, its shadow (rim and drop) and its grain. */
			--card-surface: var(--knead-surface-raised, var(--knead-elevation-raised-surface, #ffffff));
			--card-sheen: var(--knead-sheen-raised, none);
			--card-elevation: var(--knead-elevation-raised, none);
			--card-grain: var(--knead-grain-raised, 0);
			--card-pad-block: var(--knead-space-card-pad-block, var(--knead-space-4, 1rem));
			--card-pad-inline: var(--knead-space-card-pad-inline, var(--knead-space-4, 1rem));
			position: relative;
			isolation: isolate;
			min-inline-size: 0;
			/* A neutral card has no rail: its start edge is the same 1px border as its other sides. */
			border: 1px solid var(--knead-border, #d2cbc0);
			border-radius: var(--knead-radius-container, var(--knead-radius-md, 1rem));
			/* The light falls across the surface: the sheen over the surface colour, the grain on top. */
			background-color: var(--card-surface);
			background-image: var(--card-sheen);
			box-shadow: var(--card-elevation);
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, inherit);
			font-size: var(--knead-type-body-size, 1rem);
			font-weight: var(--knead-type-body-weight, 400);
		}
		[data-elevation='resting'],
		[data-elevation='flat'] {
			--card-surface: var(--knead-surface-resting, var(--knead-elevation-flat-surface, #fcfaf6));
			--card-sheen: var(--knead-sheen-resting, none);
			--card-elevation: var(--knead-elevation-resting, var(--knead-elevation-flat, none));
			--card-grain: var(--knead-grain-resting, 0);
		}
		[data-elevation='floating'] {
			--card-surface: var(
				--knead-surface-floating,
				var(--knead-elevation-floating-surface, #ffffff)
			);
			--card-sheen: var(--knead-sheen-floating, none);
			--card-elevation: var(--knead-elevation-floating, none);
			--card-grain: var(--knead-grain-floating, 0);
		}
		/* The layer's still grain, under the content and never animated. */
		section::before {
			content: '';
			position: absolute;
			inset: 0;
			z-index: -1;
			border-radius: inherit;
			background-image: var(--knead-grain-tile, none);
			background-size: 220px;
			opacity: var(--card-grain);
			mix-blend-mode: var(--knead-grain-blend, normal);
			animation: none !important;
			pointer-events: none;
		}
		/* The whole card carries the tint: fill and border (the sheen stays), the rail in the tone's colour. */
		[data-tint='card'] {
			border-color: var(--card-tone-border);
			background-color: var(--card-tint);
		}
		/*
		 * The tone rail is a tone feature: every tone but neutral marks the start edge in its colour.
		 * Width and colour only, so stale's dashed style below survives.
		 */
		section:not([data-tone='neutral']) {
			border-inline-start-width: 0.3125rem;
			border-inline-start-color: var(--card-edge);
		}
		[data-tone='info'] {
			--card-edge: var(--knead-tone-info-edge, #3a6db0);
			--card-tint: var(--knead-tone-info-surface, #e7eff9);
			--card-tone-border: var(--knead-tone-info-border, var(--knead-border, #d2cbc0));
			--card-tone-text: var(--knead-tone-info-text, #1f4a80);
		}
		[data-tone='success'] {
			--card-edge: var(--knead-tone-success-edge, #3a8656);
			--card-tint: var(--knead-tone-success-surface, #e4f2e8);
			--card-tone-border: var(--knead-tone-success-border, var(--knead-border, #d2cbc0));
			--card-tone-text: var(--knead-tone-success-text, #1d5a35);
		}
		[data-tone='warning'] {
			--card-edge: var(--knead-tone-warning-edge, #b07a12);
			--card-tint: var(--knead-tone-warning-surface, #faf0d7);
			--card-tone-border: var(--knead-tone-warning-border, var(--knead-border, #d2cbc0));
			--card-tone-text: var(--knead-tone-warning-text, #6a4800);
		}
		[data-tone='danger'] {
			--card-edge: var(--knead-tone-danger-edge, #b8413a);
			--card-tint: var(--knead-tone-danger-surface, #fbe9e5);
			--card-tone-border: var(--knead-tone-danger-border, var(--knead-border, #d2cbc0));
			--card-tone-text: var(--knead-tone-danger-text, #8c2620);
		}
		[data-tone='stale'] {
			--card-edge: var(--knead-tone-stale-edge, #8f877d);
			--card-tint: var(--knead-tone-stale-surface, #eeebe6);
			--card-tone-border: var(--knead-tone-stale-border, var(--knead-border, #d2cbc0));
			--card-tone-text: var(--knead-tone-stale-text, #5c564e);
			/* A dashed edge marks staleness without relying on its color. */
			border-inline-start-style: dashed;
		}
		header {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--knead-space-1, 0.25rem) var(--knead-space-3, 0.75rem);
			padding: var(--card-pad-block) var(--card-pad-inline);
			/* The tinted band catches the same light as the card, so it isn't one flat colour either. */
			background-color: var(--card-tint);
			background-image: var(--card-sheen);
			/* Follow the card's rounded top corners without clipping the card's content. */
			border-start-start-radius: calc(
				var(--knead-radius-container, var(--knead-radius-md, 1rem)) - 1px
			);
			border-start-end-radius: calc(
				var(--knead-radius-container, var(--knead-radius-md, 1rem)) - 1px
			);
			border-block-end: 1px solid var(--knead-border, #d2cbc0);
		}
		/* Untinted headers sit on the card, so there is no band and no divider to set them apart. */
		[data-tint='card'] header,
		[data-tint='none'] header {
			background: none;
			border-block-end: 0;
		}
		.heading {
			display: flex;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			flex: 1 1 12rem;
			min-inline-size: 0;
		}
		/* The project's line: as wide as its name, so the tone's words stay on it while they fit. */
		.project {
			flex-basis: auto;
		}
		.project .hue-label {
			flex: 0 1 auto;
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		/* Under the project's line, the title has the card's whole width. */
		.own-line {
			flex-basis: 100%;
		}
		/* A stacked, untinted header has no band to pad, so the body starts close under its words. */
		[data-header-layout='stacked']:not([data-tint='header']) > header {
			margin-block-end: calc(0.375rem - var(--card-pad-block));
			padding-block-end: 0;
		}
		.hue {
			flex: none;
			inline-size: 0.75rem;
			block-size: 0.75rem;
			border-radius: 50%;
			background: var(--card-hue);
			box-shadow: 0 0 0 1px var(--knead-surface-raised, #ffffff);
		}
		[data-tint='card'] .hue {
			box-shadow: 0 0 0 1px var(--card-tint);
		}
		[data-tint='none'] .hue {
			box-shadow: none;
		}
		.hue-label {
			flex: none;
			color: var(--card-tone-text);
			font-size: var(--knead-type-label-size, 0.75rem);
			font-weight: var(--knead-type-label-weight, 650);
			letter-spacing: 0.02em;
		}
		/* Without a tinted header the project name is plain muted text; the tone stays in the label. */
		[data-tint='card'] .hue-label,
		[data-tint='none'] .hue-label {
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
		}
		.title {
			flex: 1 1 auto;
			min-inline-size: 0;
			margin: 0;
			font: inherit;
			font-size: var(--knead-type-title-size, 1.05rem);
			font-weight: var(--knead-type-title-weight, 650);
			line-height: var(--knead-type-title-leading, 1.3);
			letter-spacing: -0.015em;
			overflow-wrap: anywhere;
		}
		.badge {
			flex: none;
			max-inline-size: 100%;
		}
		.tone-label {
			flex: none;
			max-inline-size: 100%;
			padding: 0.0625rem 0.5rem;
			border: 1px solid var(--card-edge);
			border-radius: var(--knead-radius-full, var(--knead-radius-pill, 999px));
			color: var(--card-tone-text);
			font-size: var(--knead-type-label-size, 0.75rem);
			font-weight: var(--knead-type-label-weight, 650);
			line-height: 1.5;
			overflow-wrap: anywhere;
		}
		.meta {
			flex: 1 0 100%;
			margin: 0;
			color: var(--card-tone-text);
			font-size: var(--knead-type-meta-size, 0.8rem);
			font-weight: var(--knead-type-meta-weight, 400);
			font-variant-numeric: var(--knead-font-numeric, normal);
			line-height: 1.45;
			overflow-wrap: anywhere;
		}
		[data-tint='none'] .meta {
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
		}
		.body {
			min-inline-size: 0;
			padding: var(--card-pad-block) var(--card-pad-inline);
			line-height: var(--knead-type-body-leading, 1.55);
		}
		/* Stale text is muted through colour tokens, never opacity or filters, so it stays readable. */
		[data-tone='stale'] .body {
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
		}
		footer {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			padding: 0 var(--card-pad-inline) var(--card-pad-block);
		}

		@media (forced-colors: active) {
			/* Every layer is Canvas (structure keeps --knead-surface-raised ButtonFace for Button). */
			section {
				--card-surface: Canvas;
				background-image: none;
			}
			section:not([data-tone='neutral']) {
				border-inline-start-color: CanvasText;
			}
			.hue {
				forced-color-adjust: none;
				background: CanvasText;
			}
		}
	}
</style>
