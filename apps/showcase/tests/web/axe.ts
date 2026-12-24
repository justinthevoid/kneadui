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
		await expect
			.poll(() =>
				this.#page.evaluate(
					() =>
						document
							.getAnimations()
							.filter(
								(each) =>
									each.playState === 'running' &&
									each.effect?.getComputedTiming().iterations !== Infinity
							).length
				)
			)
			.toBe(0);
		return super.analyze();
	}
}
