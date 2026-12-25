import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** Axe, once colours have stopped changing: mid-fade it reads a contrast nobody is left with. */
export default class SettledAxeBuilder extends AxeBuilder {
	readonly #page: Page;

	constructor(options: { page: Page }) {
		super(options);
		this.#page = options.page;
	}

	override async analyze() {
		// Firefox can leave a transition waiting to start for good, so after a while only what has
		// started counts.
		const started = Date.now();
		const firefox = this.#page.context().browser()?.browserType().name() === 'firefox';
		await expect
			.poll(() =>
				this.#page.evaluate(
					(early) =>
						document
							.getAnimations()
							.filter(
								(each) =>
									each.playState === 'running' &&
									(early || !each.pending) &&
									each.effect?.getComputedTiming().iterations !== Infinity
							).length,
					!firefox || Date.now() - started < 1000
				)
			)
			.toBe(0);
		return super.analyze();
	}
}
