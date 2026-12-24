<script lang="ts">
	import { fly } from 'svelte/transition';
	import { useMotion, type MotionRun, type MotionTiming } from '@kneadui/core/motion';
	import { animate } from '@kneadui/core/motion/animate';
	import { NumberFlow } from '@kneadui/core/motion/number-flow';

	interface Props {
		/** Prefixes each fixture's test id. */
		scope: string;
		numberFlow?: boolean;
	}
	let { scope, numberFlow = true }: Props = $props();

	const motion = useMotion();
	const reveal = motion.transition(fly);
	// Long, linear runs so a test can interrupt them.
	const timings: Record<string, MotionTiming> = {
		normal: { duration: 1500, easing: 'linear' },
		delayed: { duration: 1500, delay: 600, easing: 'linear' },
		zero: { duration: 0 },
		'bad-easing': { duration: 1500, easing: 'not-an-easing' }
	};

	let shown = $state(false);
	let delayedShown = $state(false);
	let motionBox = $state<HTMLElement>();
	let far = $state(false);
	let motionThenable = $state<boolean>();
	let playBox = $state<HTMLElement>();
	let playTiming = $state('normal');
	let played = $state<boolean>();
	let playThenable = $state<boolean>();
	let count = $state(120);
	let callbackBox = $state<HTMLElement>();
	let callbackFar = $state(false);
	let callbacks = $state(0);
	let partialBox = $state<HTMLElement>();
	let flowEvents = $state(0);
	// NumberFlow's animation events, passed past the wrapper's types: it should never call them.
	const flowListeners = {
		onanimationsstart: () => flowEvents++,
		onanimationsfinish: () => flowEvents++
	} as {};

	/** Weak references to every run `animate()` returns, so a test can see what stays reachable. */
	function remember(run: MotionRun) {
		const runs = ((
			window as unknown as { kneadMotionRuns?: Record<string, WeakRef<MotionRun>[]> }
		).kneadMotionRuns ??= {});
		(runs[scope] ??= []).push(new WeakRef(run));
	}

	/** Whether a run offers any completion signal. The module should return none. */
	function thenable(run: MotionRun | undefined) {
		if (!run) return false;
		const value = run as unknown as Record<string, unknown>;
		return 'then' in value || 'finished' in value || typeof value.then === 'function';
	}

	function move() {
		if (!motionBox) return;
		far = !far;
		const run = animate(motion, motionBox, { x: far ? 200 : 0 }, { duration: 1.5, ease: 'linear' });
		remember(run);
		motionThenable = thenable(run);
	}

	/** Callbacks at the top level, per value and by default: none of them should ever fire. */
	function moveWithCallbacks() {
		if (!callbackBox) return;
		callbackFar = !callbackFar;
		const count = () => callbacks++;
		const timing = { duration: 1.5, ease: 'linear', onComplete: count, onUpdate: count };
		const run = animate(
			motion,
			callbackBox,
			{ x: callbackFar ? 200 : 0, opacity: callbackFar ? 0.6 : 1 },
			{ ...timing, x: timing, default: timing } as unknown as Parameters<typeof animate>[3]
		);
		remember(run);
	}

	/** A run that moves and fades; `fade` later takes its opacity over, leaving it only `x`. */
	function moveAndFade() {
		if (!partialBox) return;
		remember(
			animate(motion, partialBox, { x: 200, opacity: 0.5 }, { duration: 1.5, ease: 'linear' })
		);
	}

	function fade() {
		if (!partialBox) return;
		remember(animate(motion, partialBox, { opacity: 1 }, { duration: 0.2, ease: 'linear' }));
	}

	function play() {
		if (!playBox) return;
		const run =
			playTiming === 'jiggle'
				? motion.jiggle(playBox)
				: motion.play(
						playBox,
						[{ transform: 'translateX(120px)' }, { transform: 'none' }],
						timings[playTiming]
					);
		played = !!run;
		playThenable = thenable(run);
	}
</script>

<div class="fixtures" data-testid={`${scope}-engines`} data-policy={motion.policy}>
	<section aria-label={`${scope} Svelte transition`}>
		<button type="button" data-testid={`${scope}-fly-toggle`} onclick={() => (shown = !shown)}
			>{shown ? 'Hide' : 'Show'} the box</button
		>
		<div class="stage">
			{#if shown}
				<div
					class="box"
					data-testid={`${scope}-fly-box`}
					transition:reveal={{ x: 200, duration: 1500 }}
				>
					Svelte
				</div>
			{/if}
		</div>
	</section>

	<section aria-label={`${scope} delayed Svelte transition`}>
		<button
			type="button"
			data-testid={`${scope}-delayed-toggle`}
			onclick={() => (delayedShown = !delayedShown)}
			>{delayedShown ? 'Hide' : 'Show'} the delayed box</button
		>
		<div class="stage">
			{#if delayedShown}
				<div
					class="box"
					data-testid={`${scope}-delayed-box`}
					transition:reveal={{ x: 200, delay: 300, duration: 1500 }}
				>
					Delayed
				</div>
			{/if}
		</div>
	</section>

	<section aria-label={`${scope} Motion`}>
		<button type="button" data-testid={`${scope}-motion-toggle`} onclick={move}
			>Move the box {far ? 'back' : 'across'}</button
		>
		<div class="stage">
			<div
				class="box"
				bind:this={motionBox}
				data-testid={`${scope}-motion-box`}
				data-target={far ? 200 : 0}
				data-thenable={motionThenable}
			>
				Motion
			</div>
		</div>
	</section>

	<section aria-label={`${scope} Motion with callbacks`}>
		<button type="button" data-testid={`${scope}-callback-toggle`} onclick={moveWithCallbacks}
			>Move the callback box {callbackFar ? 'back' : 'across'}</button
		>
		<div class="stage">
			<div
				class="box"
				bind:this={callbackBox}
				data-testid={`${scope}-callback-box`}
				data-callbacks={callbacks}
			>
				Callbacks
			</div>
		</div>
	</section>

	<section aria-label={`${scope} Motion, partly taken over`}>
		<button type="button" data-testid={`${scope}-partial-go`} onclick={moveAndFade}
			>Move and fade the box</button
		>
		<button type="button" data-testid={`${scope}-partial-fade`} onclick={fade}
			>Fade it back in</button
		>
		<div class="stage">
			<div class="box" bind:this={partialBox} data-testid={`${scope}-partial-box`}>Partly</div>
		</div>
	</section>

	<section aria-label={`${scope} WAAPI`}>
		<label
			>Play timing
			<select data-testid={`${scope}-play-timing`} bind:value={playTiming}>
				<option value="normal">1.5 s linear</option>
				<option value="delayed">1.5 s after 600 ms</option>
				<option value="jiggle">Continuous edit jiggle</option>
				<option value="zero">0 ms</option>
				<option value="bad-easing">Invalid easing</option>
			</select></label
		>
		<button type="button" data-testid={`${scope}-play-toggle`} onclick={play}>Play</button>
		<div class="stage">
			<div
				class="box"
				bind:this={playBox}
				data-testid={`${scope}-play-box`}
				data-played={played}
				data-thenable={playThenable}
			>
				WAAPI
			</div>
		</div>
	</section>

	{#if numberFlow}
		<section aria-label={`${scope} NumberFlow`}>
			<button
				type="button"
				data-testid={`${scope}-number-toggle`}
				onclick={() => (count = count === 120 ? 98765 : 120)}>Change the number</button
			>
			<p class="number" data-testid={`${scope}-number`} data-events={flowEvents}>
				<NumberFlow
					class="flow"
					data-testid={`${scope}-flow`}
					data-fixture="count"
					value={count}
					transformTiming={{ duration: 1500, easing: 'linear' }}
					spinTiming={{ duration: 1500, easing: 'linear' }}
					opacityTiming={{ duration: 1500, easing: 'linear' }}
					{...flowListeners}
				/>
			</p>
		</section>
	{/if}
</div>

<style>
	.fixtures {
		display: grid;
		gap: 1rem;
	}
	section {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
	}
	.stage {
		inline-size: 20rem;
		max-inline-size: 100%;
		block-size: 2.5rem;
		overflow: hidden;
	}
	.box {
		display: grid;
		place-items: center;
		inline-size: 5rem;
		block-size: 2.5rem;
		border-radius: 0.5rem;
		background: #684936;
		color: #fffaf5;
		font-size: 0.8rem;
	}
	.number {
		margin: 0;
		font-size: 1.5rem;
		font-variant-numeric: tabular-nums;
	}
	button,
	select {
		min-block-size: 2.75rem;
		font: inherit;
	}
</style>
