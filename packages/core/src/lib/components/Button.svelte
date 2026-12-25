<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import type { IconProps } from './Icon.svelte';

	export interface ButtonProps extends Omit<HTMLButtonAttributes, 'children'> {
		variant?: 'primary' | 'secondary' | 'ghost' | 'quiet' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		busy?: boolean;
		children?: Snippet;
		iconOnly?: boolean;
		label?: string;
		/** An individually imported icon component; decorative inside a named button. */
		icon?: IconProps['icon'];
		/** The rendered button, bindable. */
		ref?: HTMLElement | null;
	}

	type RequiredName = { label: string } | { 'aria-label': string } | { 'aria-labelledby': string };

	// Preserve the extensible attribute interface, but make the rendered component's
	// contract strict: an imported icon needs text or a name, and an icon-only flag
	// (including a dynamic boolean) always needs a name.
	type ButtonInputProps = ButtonProps &
		(
			| { iconOnly?: false; icon?: undefined }
			| { iconOnly?: false; children: Snippet }
			| RequiredName
		);
</script>

<script lang="ts">
	import { Button as BitsButton } from 'bits-ui';
	import Icon from './Icon.svelte';

	let {
		variant = 'secondary',
		size = 'md',
		iconOnly = false,
		busy = false,
		icon,
		label,
		'aria-label': ariaLabel,
		'aria-labelledby': labelledBy,
		children,
		class: className,
		type = 'button',
		disabled = false,
		ref = $bindable(null),
		...rest
	}: ButtonInputProps = $props();
	const accessibleLabel = $derived(
		ariaLabel?.trim() || (iconOnly ? label?.trim() || undefined : (ariaLabel ?? undefined))
	);
</script>

<!-- Always a button: an href from an untyped spread never turns it into a link. -->
<BitsButton.Root
	{...rest}
	href={undefined}
	bind:ref
	{type}
	{disabled}
	aria-label={accessibleLabel}
	aria-labelledby={labelledBy}
	class={['knead-button', className]}
	data-knead="button"
	data-variant={variant}
	data-size={size}
	data-icon-only={iconOnly}
	data-busy={busy}
	aria-busy={busy || undefined}
>
	<span class="visual" data-knead="press-visual">
		{#if icon}<span class="button-glyph" aria-hidden="true"
				><Icon {icon} size={size === 'lg' ? 24 : size === 'sm' ? 16 : 20} /></span
			>{/if}
		{#if children}{@render children()}{:else if !iconOnly || !icon}{label}{/if}
		{#if busy}<span class="busy-ring" data-knead="busy-ring" aria-hidden="true"></span>{/if}
	</span>
</BitsButton.Root>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* Bits UI renders the <button>, so Svelte can't scope it: its selectors are :global, and each
	   one requires [data-knead='button'] so it matches only Knead's own button. Button-only rules
	   carry it plainly, standing in for the scoping class; rules on the scoped .visual and .busy-ring
	   already gain that class there, so they carry it in :where() and keep the specificity they had
	   when the button was scoped. */
	@layer knead.parts {
		:global(.knead-button[data-knead='button']) {
			display: inline-flex;
			align-items: stretch;
			justify-content: center;
			min-block-size: var(--knead-control-size, 2.75rem);
			min-inline-size: var(--knead-control-size, 2.75rem);
			padding: 0;
			border: 0;
			/* Buttons are pills (DESIGN.md), labelled at the meta size. */
			border-radius: var(--knead-radius-full, var(--knead-radius-container, 0.85rem));
			background: transparent;
			color: var(--knead-text, #292825);
			font: inherit;
			font-family: var(--knead-font-body, inherit);
			font-size: var(--knead-type-meta-size, 0.875rem);
			font-weight: 650;
			font-variant-numeric: var(--knead-font-numeric, normal);
			line-height: 1.3;
			text-decoration: none;
			cursor: pointer;
			-webkit-tap-highlight-color: transparent;
			touch-action: manipulation;
		}
		.visual {
			display: inline-flex;
			flex: 1;
			align-items: center;
			justify-content: center;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			overflow-wrap: anywhere;
			padding: 0.6rem 1.1rem;
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: inherit;
			background: var(--knead-surface-raised, #fffefa);
			box-shadow: var(--knead-shadow-resting, 0 1px 2px #0000000a);
			transform-origin: center;
			transition:
				transform var(--knead-duration-fast, 120ms) var(--knead-ease, ease),
				box-shadow var(--knead-duration-fast, 120ms) ease;
		}
		:global(.knead-button[data-variant='primary']:where([data-knead='button'])) .visual {
			border-color: transparent;
			background: var(--knead-accent, #745845);
			color: var(--knead-on-accent, #fff);
		}
		:global(
				.knead-button:is([data-variant='ghost'], [data-variant='quiet']):where(
						[data-knead='button']
					)
			)
			.visual {
			border-color: transparent;
			background: transparent;
			box-shadow: none;
		}
		:global(.knead-button[data-icon-only='true']:where([data-knead='button'])) .visual {
			padding: 0.6rem;
		}
		:global(.knead-button[data-knead='button'][data-size='sm']) {
			font-size: var(--knead-type-label-size, 0.8rem);
		}
		:global(.knead-button[data-size='sm']:where([data-knead='button'])) .visual {
			padding: 0.45rem 0.75rem;
		}
		:global(.knead-button[data-knead='button'][data-size='lg']) {
			min-block-size: max(var(--knead-control-size, 2.75rem), 3.25rem);
		}
		:global(.knead-button[data-size='lg']:where([data-knead='button'])) .visual {
			padding: 0.85rem 1.35rem;
		}
		:global(.knead-button[data-knead='button']:focus-visible) {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 3px;
		}
		:global(.knead-button[data-knead='button']:disabled) {
			cursor: not-allowed;
			opacity: 0.45;
		}
		:global(.knead-button:active:not(:disabled):where([data-knead='button'])) .visual {
			transform: scale(var(--knead-press-scale, 0.96));
		}
		/* Busy: the label stays in layout (stable width) and in the accessible name, but is inked
		   transparent while a ring takes its place. Busy does not block activation; pair it with
		   disabled when a second press must be prevented. */
		:global(.knead-button[data-knead='button'][data-busy='true']) {
			cursor: progress;
		}
		:global(.knead-button[data-busy='true']:where([data-knead='button'])) .visual {
			position: relative;
			color: transparent;
		}
		.busy-ring {
			position: absolute;
			inset-block-start: 50%;
			inset-inline-start: 50%;
			inline-size: 1.1em;
			block-size: 1.1em;
			box-sizing: border-box;
			margin: -0.55em 0 0 -0.55em;
			border: 2px solid var(--knead-text, #292825);
			border-inline-end-color: transparent;
			border-radius: 50%;
			animation: knead-button-busy 0.8s linear infinite;
		}
		:global(.knead-button[data-variant='primary']:where([data-knead='button'])) .busy-ring {
			border-color: var(--knead-on-accent, #fff);
			border-inline-end-color: transparent;
		}
		@keyframes knead-button-busy {
			to {
				transform: rotate(1turn);
			}
		}
		@media (hover: hover) {
			:global(.knead-button:hover:not(:disabled):where([data-knead='button'])) .visual {
				background: var(--knead-surface-muted, #eeebe4);
			}
			:global(
					.knead-button[data-variant='primary']:hover:not(:disabled):where([data-knead='button'])
				)
				.visual {
				background: var(--knead-accent-hover, #644837);
			}
		}
		@media (prefers-reduced-motion: reduce) {
			.visual {
				transition: none;
			}
			:global(.knead-button:active:not(:disabled):where([data-knead='button'])) .visual {
				transform: none;
			}
			/* A still three-quarter ring keeps the working mark without movement. */
			.busy-ring {
				animation: none;
			}
		}
		@media (forced-colors: active) {
			.visual {
				border: 1px solid ButtonText;
			}
			:global(
					.knead-button:is([data-variant='ghost'], [data-variant='quiet']):where(
							[data-knead='button']
						)
				)
				.visual {
				border-color: ButtonText;
			}
			:global(
					.knead-button:is([data-variant='ghost'], [data-variant='quiet']):disabled:where(
							[data-knead='button']
						)
				)
				.visual {
				border-color: GrayText;
			}
			/* A primary fill keeps its system pair without the forced text backplate, so labels and
			   icons both read: HighlightText on Highlight. */
			:global(.knead-button[data-variant='primary']:where([data-knead='button'])) .visual {
				forced-color-adjust: none;
				border-color: currentColor;
				background: Highlight;
				color: HighlightText;
			}
			/* Disabled reads as the system draws it: GrayText on Canvas, not the enabled pair. */
			:global(.knead-button[data-variant='primary']:disabled:where([data-knead='button'])) .visual {
				background: Canvas;
				color: GrayText;
				border-color: GrayText;
			}
			/* Later and as specific as the disabled rule, so a busy label stays hidden. */
			:global(.knead-button[data-busy='true']:where([data-knead='button'])) .visual,
			:global(.knead-button[data-variant='primary'][data-busy='true']:where([data-knead='button']))
				.visual {
				forced-color-adjust: none;
				color: transparent;
			}
			.busy-ring {
				border-color: ButtonText;
				border-inline-end-color: transparent;
			}
			:global(.knead-button[data-variant='primary']:where([data-knead='button'])) .busy-ring {
				border-color: HighlightText;
				border-inline-end-color: transparent;
			}
			:global(.knead-button[data-variant='primary']:disabled:where([data-knead='button']))
				.busy-ring {
				border-color: GrayText;
				border-inline-end-color: transparent;
			}
			:global(.knead-button[data-knead='button']:disabled) {
				color: GrayText;
				opacity: 1;
			}
		}

		:global(.knead-button[data-variant='danger']:where([data-knead='button'])) .visual {
			border-color: transparent;
			background: var(--knead-tone-danger-text, #913d32);
			color: var(--knead-tone-danger-on, #fff);
		}
		/*
		 * Selected: a pressed toggle (aria-pressed) or the current item (aria-current), in the look a
		 * selected Chip has: the muted fill inside a 2px accent edge, which hover alone never draws.
		 * Focus stays outside the button, so the two show together. Filled buttons take an inner ring.
		 */
		:global(
				.knead-button:is(
						[aria-pressed='true'],
						[aria-current]:not([aria-current='false'], [aria-current=''])
					):not([data-variant='primary'], [data-variant='danger']):where([data-knead='button'])
			)
			.visual {
			border-color: var(--knead-accent, #745845);
			background: var(--knead-surface-muted, #eeebe4);
			box-shadow: inset 0 0 0 1px var(--knead-accent, #745845);
		}
		:global(
				.knead-button:is([data-variant='primary'], [data-variant='danger']):is(
						[aria-pressed='true'],
						[aria-current]:not([aria-current='false'], [aria-current=''])
					):where([data-knead='button'])
			)
			.visual {
			outline: 2px solid var(--knead-on-accent, #fff);
			outline-offset: -5px;
		}
		:global(
				.knead-button[data-variant='danger']:is(
						[aria-pressed='true'],
						[aria-current]:not([aria-current='false'], [aria-current=''])
					):where([data-knead='button'])
			)
			.visual {
			outline-color: var(--knead-tone-danger-on, #fff);
		}
		@media (forced-colors: active) {
			/* Box shadows are dropped here, so the edge thickens with an outline inside it. */
			:global(
					.knead-button:is(
							[aria-pressed='true'],
							[aria-current]:not([aria-current='false'], [aria-current=''])
						):not([data-variant='primary'], [data-variant='danger']):where([data-knead='button'])
				)
				.visual {
				border-color: Highlight;
				outline: 2px solid Highlight;
				outline-offset: -3px;
			}
			:global(
					.knead-button[data-variant='primary']:is(
							[aria-pressed='true'],
							[aria-current]:not([aria-current='false'], [aria-current=''])
						):where([data-knead='button'])
				)
				.visual {
				outline-color: HighlightText;
			}
			:global(
					.knead-button[data-variant='danger']:is(
							[aria-pressed='true'],
							[aria-current]:not([aria-current='false'], [aria-current=''])
						):where([data-knead='button'])
				)
				.visual {
				outline-color: ButtonText;
			}
			:global(
					.knead-button:is(
							[aria-pressed='true'],
							[aria-current]:not([aria-current='false'], [aria-current=''])
						):disabled:where([data-knead='button'])
				)
				.visual {
				border-color: GrayText;
				outline-color: GrayText;
			}
		}
		.button-glyph {
			display: inline-flex;
			flex: none;
		}
		:global(.knead-button[data-busy='true']:where([data-knead='button'])) .button-glyph {
			visibility: hidden;
		}
		:global(.knead-button[data-variant='danger'][data-busy='true']:where([data-knead='button']))
			.visual {
			color: transparent;
		}
		:global(.knead-button[data-variant='danger']:where([data-knead='button'])) .busy-ring {
			border-color: var(--knead-tone-danger-on, #fff);
			border-inline-end-color: transparent;
		}
		@media (hover: hover) {
			:global(
					.knead-button[data-variant='danger']:hover:not(:disabled):where([data-knead='button'])
				)
				.visual {
				background: var(--knead-tone-danger-text, #913d32);
				box-shadow: var(--knead-elevation-raised, none);
			}
		}
		@media (forced-colors: active) {
			:global(.knead-button[data-variant='danger']:where([data-knead='button'])) .visual {
				forced-color-adjust: none;
				background: Canvas;
				border-color: ButtonText;
				color: ButtonText;
			}
			:global(
					.knead-button[data-variant='danger']:hover:not(:disabled):where([data-knead='button'])
				)
				.visual {
				background: Canvas;
			}
			:global(.knead-button[data-variant='danger']:disabled:where([data-knead='button'])) .visual {
				border-color: GrayText;
				color: GrayText;
			}
			:global(.knead-button[data-variant='danger'][data-busy='true']:where([data-knead='button']))
				.visual {
				color: transparent;
			}
			:global(.knead-button[data-variant='danger']:where([data-knead='button'])) .busy-ring {
				border-color: ButtonText;
				border-inline-end-color: transparent;
			}
			:global(.knead-button[data-variant='danger']:disabled:where([data-knead='button']))
				.busy-ring {
				border-color: GrayText;
				border-inline-end-color: transparent;
			}
		}
	}
</style>
