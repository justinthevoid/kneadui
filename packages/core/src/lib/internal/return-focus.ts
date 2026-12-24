// Where the keyboard goes when a template's detail closes (Dashboard, Home). The panels put focus
// back where it was; this covers what they can't: a detail the app opened or closed, one opened
// while another was showing, and an opener that left the page.
import { tick } from 'svelte';

export interface FocusReturnOptions {
	/** Takes focus when nothing better is left. */
	readonly root: () => HTMLElement | undefined;
	/** Whether a detail is open now: then focus belongs to it. */
	readonly isOpen: () => boolean;
	/** What opens this detail, if it is on the page. */
	readonly opener: (id: string) => HTMLElement | null | undefined;
	/** Whether an element opens some other detail, so focus put back there is one opening too old. */
	readonly isOpener: (element: Element) => boolean;
}

export function createFocusReturn({ root, isOpen, opener, isOpener }: FocusReturnOptions) {
	let before: Element | null = null;

	function give(id: string) {
		const fallback = root();
		if (isOpen() || !fallback?.isConnected) return;
		const active = document.activeElement;
		const lost = !active || active === document.body;
		const target = opener(id);
		if (target) {
			if (lost || active === before || isOpener(active)) target.focus();
		} else if (lost) {
			// The opener went, so the keyboard carries on from the template.
			fallback.tabIndex = -1;
			fallback.focus({ preventScroll: true });
		}
	}

	return {
		/** Call as a detail opens, while focus is still where it was. */
		opened: () => void (before = document.activeElement),
		/**
		 * An attachment for the detail's content. A panel holds on to focus until it has left the
		 * page, whoever closed it, so the opener's turn comes once the content is gone.
		 */
		onGone: (id: string) => () => () => void tick().then(() => give(id))
	};
}
