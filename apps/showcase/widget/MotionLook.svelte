<script lang="ts">
	import { Button } from '@kneadui/core';
	import { useMotion, type MotionRun, type MotionValues } from '@kneadui/core/motion';
	import { animate } from '@kneadui/core/motion/animate';
	import { fade } from 'svelte/transition';

	// The Look tab's Motion section: DESIGN.md's motion values as the theme computes them here,
	// and one sample of each kind of movement, under whatever the policy is now.
	const motion = useMotion();
	const reveal = motion.transition(fade);

	let section: HTMLElement | undefined = $state();
	let springBox: HTMLElement | undefined = $state();
	let shown = $state(true);
	let sprung = $state(false);
	let lifted = $state(false);
	let jiggling = $state(false);
	const tiles: HTMLElement[] = $state([]);
	let jiggles: MotionRun[] = [];

	// Read after the DOM shows the new policy, so structure.css's reduced and none values count.
	let values: MotionValues | undefined = $state();
	$effect(() => {
		void motion.policy;
		if (section) values = motion.values(section);
	});
	const rows = $derived(
		values
			? [
					['fast', `${values.fast}ms`],
					['medium', `${values.medium}ms`],
					['slow', `${values.slow}ms`],
					['stagger', `${values.stagger}ms`],
					['ease', values.ease],
					['spring', `${values.springDuration}ms, bounce ${values.springBounce}`],
					['lift', `${values.liftDuration}ms to ${values.liftScale}`],
					['jiggle', `${values.jiggleSwing}ms per swing, ${values.jiggleAngle}°`],
					['long press', `${values.longPress}ms`],
					['drag threshold', `${values.dragThreshold}px`],
					['reflow dwell', `${values.reflowDwell}ms`]
				]
			: []
	);

	function spring() {
		if (!springBox) return;
		sprung = !sprung;
		// No duration or type: the house spring.
		animate(motion, springBox, { x: sprung ? 120 : 0 });
	}

	function stopJiggle() {
		for (const run of jiggles) run.stop();
		jiggles = [];
	}

	function toggleJiggle() {
		jiggling = !jiggling;
		stopJiggle();
		if (!jiggling) return;
		jiggles = tiles.flatMap((tile, index) => motion.jiggle(tile, index) ?? []);
	}

	// Edit mode ends when the policy tightens: the module stops the jiggle, so the toggle follows.
	$effect(() => {
		if (!motion.allowed && jiggling) {
			jiggling = false;
			jiggles = [];
		}
	});
	$effect(() => stopJiggle);
</script>

<section
	class="section"
	data-look-section="motion"
	data-policy={motion.policy}
	aria-labelledby="look-motion"
	bind:this={section}
>
	<h2 id="look-motion">Motion</h2>
	<p class="note">
		DESIGN.md's values as the theme computes them now. Under reduced every movement is a 120ms fade
		or an instant change; under none nothing moves. Edit mode's jiggle is the one loop.
	</p>
	<dl class="values">
		{#each rows as [name, value] (name)}
			<div class="value">
				<dt>{name}</dt>
				<dd data-look-value={name}>{value}</dd>
			</div>
		{/each}
	</dl>
	<div class="samples">
		<div class="sample">
			<Button data-look-run="fade" onclick={() => (shown = !shown)}>Fade</Button>
			<div class="stage">
				{#if shown}
					<span
						class="chip"
						data-look-target="fade"
						transition:reveal={{ duration: values?.medium }}>Scrim</span
					>
				{/if}
			</div>
		</div>
		<div class="sample">
			<Button data-look-run="spring" onclick={spring}>Spring</Button>
			<div class="stage">
				<span class="chip" data-look-target="spring" bind:this={springBox}>Tile</span>
			</div>
		</div>
		<div class="sample">
			<Button data-look-run="lift" aria-pressed={lifted} onclick={() => (lifted = !lifted)}
				>Lift</Button
			>
			<div class="stage">
				<span class="chip lift" class:lifted data-look-target="lift">Widget</span>
			</div>
		</div>
		<div class="sample">
			<Button data-look-run="jiggle" aria-pressed={jiggling} onclick={toggleJiggle}
				>{jiggling ? 'Done' : 'Edit'}</Button
			>
			<div class="stage">
				{#each [0, 1, 2] as index (index)}
					<span class="chip" data-look-target="jiggle" bind:this={tiles[index]}>{index + 1}</span>
				{/each}
			</div>
		</div>
	</div>
</section>

<style>
	.section {
		display: grid;
		gap: var(--knead-space-3, 0.75rem);
	}

	h2 {
		margin: 0;
		font-size: 1.125rem;
	}

	.note {
		max-inline-size: 60ch;
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
		font-size: 0.875rem;
	}

	.values {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(14rem, 100%), 1fr));
		gap: var(--knead-space-1, 0.25rem) var(--knead-space-4, 1rem);
		margin: 0;
		font-size: 0.875rem;
	}

	.value {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--knead-space-2, 0.5rem);
		min-inline-size: 0;
	}

	dt {
		color: var(--knead-text-tertiary, GrayText);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
		font-variant-numeric: var(--knead-font-numeric, tabular-nums);
	}

	.samples {
		display: flex;
		flex-wrap: wrap;
		gap: var(--knead-space-5, 1.25rem);
	}

	.sample {
		display: grid;
		gap: var(--knead-space-2, 0.5rem);
		justify-items: start;
	}

	.stage {
		display: flex;
		gap: var(--knead-space-2, 0.5rem);
		inline-size: min(12rem, 100%);
		min-block-size: 2.5rem;
		align-items: center;
	}

	.chip {
		box-sizing: border-box;
		display: grid;
		place-items: center;
		min-inline-size: 3rem;
		block-size: 2.25rem;
		padding: 0 var(--knead-space-2, 0.5rem);
		border: 1px solid var(--knead-border, CanvasText);
		border-radius: var(--knead-radius-element, 0.75rem);
		background: var(--knead-surface-raised, Canvas);
		box-shadow: var(--knead-elevation-resting, none);
		font-size: 0.8125rem;
	}

	.lift {
		transition: transform var(--knead-lift-duration, 160ms) var(--knead-ease, ease);
	}

	.lift.lifted {
		transform: scale(var(--knead-lift-scale, 1.04));
	}
</style>
