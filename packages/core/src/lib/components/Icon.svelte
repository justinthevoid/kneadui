<script module lang="ts">
	import type { Component } from 'svelte';

	/** Icon's props. */
	export interface IconProps {
		/**
		 * An imported icon component: `@lucide/svelte/icons/<name>` for a still icon, or
		 * `@jis3r/icons/icons/<name>` (Moving Icons) with `animated`. Import each icon on its own,
		 * never a barrel.
		 */
		icon: Component<any>;
		/** True only for a Moving Icons component: Icon passes it `animate` and plays it. */
		animated?: boolean;
		/**
		 * The icon's accessible name. Without one (or with only whitespace) the icon is decorative
		 * and hidden from assistive technology; the control around it carries the name.
		 */
		label?: string;
		/** Width and height in px. Default 20. */
		size?: number;
		/** Default 2. */
		strokeWidth?: number;
		/** Plays an animated icon from code; still only while motion is allowed. */
		animate?: boolean;
		class?: string;
	}
</script>

<script lang="ts">
	import { allowedFor, useMotion } from '../motion/motion.svelte.js';

	/** What counts as the control around an icon: its hover and keyboard focus play it. */
	const controlSelector =
		'button, a[href], summary, label, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [tabindex]:not([tabindex="-1"])';

	let {
		icon: Glyph,
		animated = false,
		label,
		size = 20,
		strokeWidth = 2,
		animate = false,
		class: className = ''
	}: IconProps = $props();

	const motion = useMotion();
	let playing = $state(false);
	// Whether the DOM lets this icon move: a restricting [data-knead-theme][data-motion] ancestor
	// holds it still even where the context allows. False until mounted, so nothing plays early.
	let placeAllows = $state(false);
	const name = $derived(label?.trim() || undefined);
	// Only `full` plays; reduced and none hold the icon still, mid-play included.
	const moving = $derived(animated && motion.allowed && (playing || (animate && placeAllows)));

	$effect(() => {
		if (!motion.allowed) playing = false;
	});

	// The inner icon's own root is never read: Moving Icons carries a fixed role="img" and
	// aria-label="<name>", so the wrapper's label (or nothing) is all a screen reader gets.
	function silenceInner(root: HTMLSpanElement) {
		// The {#if animated} branch re-creates the inner component, so both are read.
		void Glyph;
		void animated;
		root.firstElementChild?.setAttribute('aria-hidden', 'true');
	}

	/** Re-reads the DOM ceiling whenever the policy or the from-code `animate` changes. */
	function gateFromCode(root: HTMLSpanElement) {
		void animate;
		placeAllows = allowedFor(motion, root);
	}

	function focusVisible(element: Element): boolean {
		try {
			return element.matches(':focus-visible');
		} catch {
			return false;
		}
	}

	/** Plays an animated icon on its control's hover and keyboard focus. */
	function triggers(root: HTMLSpanElement) {
		if (!animated) return;
		const control = root.closest<HTMLElement>(controlSelector) ?? root;
		let hovered = false;
		let focused = false;
		let frame = 0;

		const animations = () => root.getAnimations({ subtree: true });
		// A forwards-filled animation stays in getAnimations once finished; it no longer plays.
		const unfinished = () =>
			animations().filter((animation) => animation.playState !== 'finished').length;
		const loops = () =>
			animations().some((animation) => animation.effect?.getTiming().iterations === Infinity);

		function stop() {
			cancelAnimationFrame(frame);
			frame = 0;
			playing = false;
		}

		function start() {
			// A trigger during a play doesn't restart it.
			if (playing || !allowedFor(motion, root)) return;
			playing = true;
			// An icon that starts nothing would hold the play forever, so look once styles apply.
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				frame = requestAnimationFrame(() => {
					frame = 0;
					if (playing && unfinished() === 0) playing = false;
				});
			});
		}

		/** A play ends when the icon's CSS animations (or transitions) have all ended. */
		function ended() {
			if (playing && unfinished() === 0) stop();
		}

		/** An endlessly looping icon plays only while hovered or focused. */
		function release() {
			if (playing && !hovered && !focused && loops()) stop();
		}

		const enter = () => {
			hovered = true;
			start();
		};
		const leave = () => {
			hovered = false;
			release();
		};
		const focusIn = (event: FocusEvent) => {
			if (!(event.target instanceof Element) || !focusVisible(event.target)) return;
			focused = true;
			start();
		};
		const focusOut = (event: FocusEvent) => {
			if (event.relatedTarget instanceof Node && control.contains(event.relatedTarget)) return;
			focused = false;
			release();
		};
		// Moving Icons also plays itself on its own mouseenter; Icon alone decides when it plays.
		const ownHover = (event: Event) => {
			if (event.target !== root) event.stopPropagation();
		};

		control.addEventListener('pointerenter', enter);
		control.addEventListener('pointerleave', leave);
		control.addEventListener('focusin', focusIn);
		control.addEventListener('focusout', focusOut);
		root.addEventListener('mouseenter', ownHover, true);
		root.addEventListener('mouseleave', ownHover, true);
		for (const type of ['animationend', 'animationcancel', 'transitionend', 'transitioncancel']) {
			root.addEventListener(type, ended);
		}
		return () => {
			cancelAnimationFrame(frame);
			// A play never outlives its triggers: turning `animated` off and on doesn't resume it.
			playing = false;
			control.removeEventListener('pointerenter', enter);
			control.removeEventListener('pointerleave', leave);
			control.removeEventListener('focusin', focusIn);
			control.removeEventListener('focusout', focusOut);
			root.removeEventListener('mouseenter', ownHover, true);
			root.removeEventListener('mouseleave', ownHover, true);
			for (const type of ['animationend', 'animationcancel', 'transitionend', 'transitioncancel']) {
				root.removeEventListener(type, ended);
			}
		};
	}
</script>

<span
	{@attach silenceInner}
	{@attach gateFromCode}
	{@attach triggers}
	class={['knead-icon', className]}
	data-knead="icon"
	data-motion={motion.policy}
	role={name ? 'img' : undefined}
	aria-label={name}
	aria-hidden={name ? undefined : 'true'}
	style:inline-size="{size}px"
	style:block-size="{size}px"
>
	{#if animated}
		<Glyph {size} {strokeWidth} animate={moving} />
	{:else}
		<Glyph {size} {strokeWidth} />
	{/if}
</span>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-icon {
			display: inline-flex;
			flex: none;
			align-items: center;
			justify-content: center;
			line-height: 0;
		}
		/* Important in a layer beats the icon set's own unlayered, scoped animation rules. */
		[data-knead='icon']:is([data-motion='reduced'], [data-motion='none']) :global(*) {
			animation: none !important;
			transition: none !important;
		}
	}
</style>
