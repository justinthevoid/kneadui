<script lang="ts">
	import { onMount } from 'svelte';
	import { createSubscriber } from 'svelte/reactivity';
	import NumberFlowBase, {
		type Format,
		type NumberFlowElement,
		type Plugin,
		type Trend,
		type Value
	} from '@number-flow/svelte';
	import { useMotion } from './motion.svelte.js';
	import { elementCeiling } from './policy.js';
	import { observeElementCeiling } from './ceiling.js';

	/**
	 * NumberFlow's props, plus attributes for the element. Attachments (`{@attach}`) are
	 * deliberately not forwarded: they would reach the element and its animation events.
	 */
	interface Props {
		value: Value;
		locales?: Intl.LocalesArgument;
		format?: Format;
		prefix?: string;
		suffix?: string;
		nonce?: string;
		willChange?: boolean;
		transformTiming?: EffectTiming;
		spinTiming?: EffectTiming;
		opacityTiming?: EffectTiming;
		/** Ignored while the motion policy is restrictive. */
		animated?: boolean;
		respectMotionPreference?: boolean;
		trend?: Trend;
		plugins?: Plugin[];
		digits?: Record<number, { max?: number }>;
		/** Not forwarded: a finished animation is never a success signal. */
		onanimationsstart?: never;
		/** Not forwarded: a finished animation is never a success signal. */
		onanimationsfinish?: never;
		[attribute: string]: unknown;
	}

	// NumberFlow's own props; everything else is an attribute of the element.
	const flowProps = new Set([
		'value',
		'locales',
		'format',
		'prefix',
		'suffix',
		'nonce',
		'willChange',
		'transformTiming',
		'spinTiming',
		'opacityTiming',
		'respectMotionPreference',
		'trend',
		'plugins',
		'digits',
		'el'
	]);
	const completion = /^on:?animations/i;

	let { animated, ...props }: Props = $props();
	const motion = useMotion();
	// Drop NumberFlow's animation events, so the wrapper offers no completion callback.
	let rest = $derived(
		Object.fromEntries(Object.entries(props).filter(([key]) => !completion.test(key))) as Props
	);
	let attributes = $derived(
		Object.fromEntries(Object.entries(rest).filter(([key]) => !flowProps.has(key)))
	);

	// A number rolls over the slow duration on the house spring curve; its digits fade with the
	// ease (DESIGN.md). Under reduced and none it changes at once (AD-8). Props passed win.
	let host: Element | undefined = $state();
	let placeholder: HTMLSpanElement | undefined = $state();
	let flow: NumberFlowElement | undefined = $state();
	// Read the actual element once mounted. The SSR placeholder's parent supplies the initial
	// ceiling before the custom element binding is available.
	let subscribe = $derived.by(() => {
		const target = flow ?? host;
		return target ? createSubscriber((update) => observeElementCeiling(target, update)) : undefined;
	});
	let ceiling = $derived.by(() => {
		subscribe?.();
		return elementCeiling(flow ?? host);
	});
	let timing = $derived.by(() => {
		void motion.policy;
		void ceiling;
		const values = motion.values(flow ?? host);
		return {
			transform: { duration: values.slow, easing: values.springCss },
			spin: { duration: values.slow, easing: values.springCss },
			opacity: { duration: values.fast, easing: values.ease }
		};
	});

	// NumberFlow's server output is declarative shadow DOM, which the browser lifts out of the
	// light DOM before Svelte hydrates, so hydrating it fails. Render the formatted text on the
	// server and on the first client pass, then the element itself.
	let mounted = $state(false);
	onMount(() => {
		// The tokens as the number's place computes them (its provider's character, reduced, none).
		host = placeholder?.parentElement ?? document.documentElement;
		mounted = true;
	});
	let text = $derived.by(() => {
		try {
			const formatted = new Intl.NumberFormat(rest.locales, rest.format).format(
				rest.value as number
			);
			return `${rest.prefix ?? ''}${formatted}${rest.suffix ?? ''}`;
		} catch {
			return String(rest.value);
		}
	});
</script>

{#if mounted}
	<!-- NumberFlow finishes its own running animations when `animated` turns false. -->
	<NumberFlowBase
		transformTiming={timing.transform}
		spinTiming={timing.spin}
		opacityTiming={timing.opacity}
		{...rest}
		bind:el={flow}
		animated={motion.allowed && ceiling === 'full' && (animated ?? true)}
	/>
{:else}
	<span bind:this={placeholder} {...attributes}>{text}</span>
{/if}
