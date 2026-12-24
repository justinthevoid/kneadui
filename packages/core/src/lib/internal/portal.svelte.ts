import { getContext, setContext } from 'svelte';

// The Knead root's portal target and each provider's theme scope (AD-14), for parts that portal.
// Internal: not exported from the package. Only the context keys are shared between requests.
const portalKey = Symbol('Knead UI portal');
const scopeKey = Symbol('Knead UI theme scope');

/** The one portal target the outermost ThemeProvider (the Knead root) renders. */
export interface KneadPortal {
	/** `null` until the root has mounted its target. */
	readonly target: HTMLElement | null;
}

/**
 * A provider's theme scope: the attributes and inline style of its root, so content portaled out
 * of it can carry them and resolve the same tokens and motion policy wherever it lands.
 */
export interface KneadScope {
	readonly attributes: Readonly<Record<string, string | undefined>>;
	readonly style: string | undefined;
}

/** The nearest Knead root's portal, or `undefined` when no ThemeProvider is above. */
export function useKneadPortal(): KneadPortal | undefined {
	return getContext<KneadPortal | undefined>(portalKey);
}

/**
 * The element a floating part portals into: the Knead root's one target or, with no provider above,
 * the first Knead root's in the document, if there is one. Read it again on each opening, so a
 * remounted root's target is found and a detached one is never used.
 */
export function portalTarget(portal: KneadPortal | undefined): HTMLElement | null {
	if (portal) return portal.target;
	if (typeof document === 'undefined') return null;
	return document.querySelector<HTMLElement>('[data-knead="portal"]');
}

/**
 * Whether `element` is in a dialog, whose modal state makes everything outside it inert, so a
 * floating part opened there stays in place instead of going to the portal.
 */
export function inDialogOf(element: Element | null | undefined): boolean {
	return Boolean(element?.closest('dialog, [data-dialog-content]'));
}

export function setKneadPortal(portal: KneadPortal): KneadPortal {
	return setContext(portalKey, portal);
}

/** The nearest ThemeProvider's scope, or `undefined` when no ThemeProvider is above. */
export function useKneadScope(): KneadScope | undefined {
	return getContext<KneadScope | undefined>(scopeKey);
}

export function setKneadScope(scope: KneadScope): KneadScope {
	return setContext(scopeKey, scope);
}
