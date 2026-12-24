<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DEV } from 'esm-env';
	import { MediaQuery } from 'svelte/reactivity';
	import { setKneadTheme, useKneadTheme } from '../context.svelte.js';
	import { plainWebHost, useKneadHost } from '../host/context.svelte.js';
	import { hostColorDeclarations } from '../host/normalise.js';
	import { hueDeclarations } from '../internal/hues.js';
	import { setKneadPortal, setKneadScope, useKneadPortal } from '../internal/portal.svelte.js';
	import { resolveMotionPolicy } from '../motion/policy.js';
	import { systemReduced } from '../motion/root.svelte.js';
	import type {
		ColorMode,
		KneadBrand,
		KneadDensity,
		KneadHost,
		KneadHues,
		KneadThemeContext,
		MotionCharacter,
		MotionPreference,
		ResolvedMotion,
		ThemeMode
	} from '../types.js';

	interface Props {
		host?: KneadHost;
		brand?: KneadBrand;
		mode?: ThemeMode;
		hostColorMode?: ColorMode;
		density?: KneadDensity;
		character?: MotionCharacter;
		motion?: MotionPreference;
		/**
		 * Project hue colours, set as `--knead-hue-<name>` for this subtree. Nested providers inherit
		 * them and re-apply `{ light, dark }` entries for their own color mode.
		 */
		hues?: KneadHues;
		/**
		 * Paints this provider as the desk: the page's surface, lit from the top left, with its grain.
		 * Use it on the provider that fills the page; inline cards and islands leave it off. Content
		 * portaled out of the provider never paints a desk.
		 */
		desk?: boolean;
		children: Snippet;
		class?: string;
	}

	let {
		host,
		brand,
		mode,
		hostColorMode,
		density,
		character,
		motion,
		hues,
		desk = false,
		children,
		class: className = ''
	}: Props = $props();
	const parent = useKneadTheme();
	const darkSystem = new MediaQuery('(prefers-color-scheme: dark)', false);
	// The host port an adapter set above, or the plain-web default when none is.
	const hostPort = useKneadHost();
	let requestedMode = $derived(mode ?? parent.mode);
	let hostMode = $derived(hostColorMode ?? parent.hostColorMode);
	// Following a host: `mode="host"` under an adapter's port. The theme then falls back to the
	// port's, and the host's colours are written for the host mapping (colours only, AD-16). On the
	// plain web, or with an explicit mode, nothing changes.
	let followsHost = $derived(requestedMode === 'host' && hostPort !== plainWebHost);
	let followedMode = $derived(hostMode ?? (followsHost ? hostPort.theme : undefined));
	let resolvedMode: ColorMode = $derived(
		requestedMode === 'dark' || requestedMode === 'light'
			? requestedMode
			: requestedMode === 'host' && followedMode
				? followedMode
				: darkSystem.current
					? 'dark'
					: 'light'
	);
	let preference = $derived(motion ?? parent.motion);
	let mergedHues: Readonly<KneadHues> = $derived(hues ? { ...parent.hues, ...hues } : parent.hues);
	// Restrictions only tighten: the parent (or the document root) and the system query cap it.
	let resolvedMotion: ResolvedMotion = $derived(
		resolveMotionPolicy(preference, parent.resolvedMotion, systemReduced())
	);

	// Getters retain a stable contextual object while props and media queries change.
	const theme: KneadThemeContext = {
		get host() {
			return host ?? parent.host;
		},
		get brand() {
			return brand ?? parent.brand;
		},
		get mode() {
			return requestedMode;
		},
		get hostColorMode() {
			return hostMode;
		},
		get resolvedMode() {
			return resolvedMode;
		},
		get density() {
			return density ?? parent.density;
		},
		get character() {
			return character ?? parent.character;
		},
		get motion() {
			return preference;
		},
		get resolvedMotion() {
			return resolvedMotion;
		},
		get hues() {
			return mergedHues;
		}
	};
	setKneadTheme(theme);
	let hueStyle = $derived(hueDeclarations(mergedHues, resolvedMode));
	let hostColorStyle = $derived(
		followsHost ? hostColorDeclarations(hostPort.colors, resolvedMode) : ''
	);
	let rootStyle = $derived([hueStyle, hostColorStyle].filter(Boolean).join(' ') || undefined);

	// The Knead root is the outermost provider: it alone renders the one portal target, and nested
	// providers pass its target on (AD-14). Every provider shares its scope, the attributes and
	// inline style of its root, so content portaled to the root's target themes as it would here.
	const isKneadRoot = useKneadPortal() === undefined;
	let portalTarget: HTMLElement | null = $state(null);
	if (isKneadRoot) {
		setKneadPortal({
			get target() {
				return portalTarget;
			}
		});
	}
	let scopeAttributes = $derived({
		'data-knead-theme': '',
		'data-host': theme.host,
		'data-brand': theme.brand,
		'data-mode': theme.resolvedMode,
		'data-density': theme.density,
		'data-character': theme.character,
		'data-motion': theme.resolvedMotion,
		'data-host-colors': followsHost ? '' : undefined
	});
	setKneadScope({
		get attributes() {
			return scopeAttributes;
		},
		get style() {
			return rootStyle;
		}
	});

	let root: HTMLDivElement | undefined = $state();
	if (DEV) {
		// Only a theme declares --knead-font-body (structure, the host mapping and forced colours
		// never do), so an empty value means the app loaded no theme. Only the first provider in
		// the document checks (a nested one never comes first), so a page warns once however many
		// top-level providers it has, and whether or not <html> carries data-knead-theme.
		$effect(() => {
			if (!root || document.querySelector('.knead-theme') !== root) return;
			if (getComputedStyle(root).getPropertyValue('--knead-font-body').trim()) return;
			console.warn(
				'Knead: no Knead theme is loaded, so parts fall back to bare defaults. ' +
					"Import '@kneadui/theme-knead/theme.css' beside '@kneadui/core/structure.css'."
			);
		});
	}
</script>

<div
	bind:this={root}
	class={['knead-theme', className]}
	data-knead-theme
	data-host={theme.host}
	data-brand={theme.brand}
	data-mode={theme.resolvedMode}
	data-requested-mode={theme.mode}
	data-density={theme.density}
	data-character={theme.character}
	data-motion={theme.resolvedMotion}
	data-host-colors={followsHost ? '' : undefined}
	data-knead-desk={desk ? '' : undefined}
	style={rootStyle}
	style:color-scheme={theme.resolvedMode}
>
	{@render children()}
	{#if isKneadRoot}
		<div class="knead-portal" data-knead="portal" bind:this={portalTarget}></div>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-theme {
			min-inline-size: 0;
			font-family: var(--knead-font-body, system-ui, sans-serif);
			color: var(--knead-text, #292825);
		}
		/* The portal target never takes part in layout. */
		.knead-portal {
			display: contents;
		}
	}
</style>
