import type { ResolvedMotion } from '../types.js';
import { elementCeiling } from './policy.js';

interface Target {
	element: Element;
	ceiling: ResolvedMotion;
	change: (ceiling: ResolvedMotion) => void;
	disconnected?: () => void;
}

interface Observation {
	targets: Set<Target>;
	observer: MutationObserver;
}

// Browser-only subscriptions, not shared provider state. One observer per live document,
// allocated on demand and disconnected when the last target releases its subscription.
const documents = new WeakMap<Document, Observation>();

function affects(record: MutationRecord, element: Element): boolean {
	if (record.type === 'attributes') return record.target.contains(element);
	// A target's ancestry can change when the target or one of its ancestors moves.
	return (
		Array.from(record.addedNodes).some((node) => node.contains(element)) ||
		Array.from(record.removedNodes).some((node) => node.contains(element))
	);
}

/** Watch the actual DOM ceiling for a mounted element or an active animation target. */
export function observeElementCeiling(
	element: Element,
	change: (ceiling: ResolvedMotion) => void,
	onDetach?: () => void
): () => void {
	const document = element.ownerDocument;
	const Observer = document?.defaultView?.MutationObserver;
	if (!Observer) return () => {};
	let observation = documents.get(document);
	if (!observation) {
		const targets = new Set<Target>();
		const observer = new Observer((records) => {
			for (const target of [...targets]) {
				if (!targets.has(target) || !records.some((record) => affects(record, target.element)))
					continue;
				// Evaluate after the mutation batch: a same-document move is still connected.
				if (!target.element.isConnected && target.disconnected) {
					target.disconnected();
					continue;
				}
				const next = elementCeiling(target.element);
				if (next === target.ceiling) continue;
				target.ceiling = next;
				target.change(next);
			}
		});
		observer.observe(document, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ['data-knead-theme', 'data-motion']
		});
		observation = { targets, observer };
		documents.set(document, observation);
	}
	const { targets, observer } = observation;
	const target: Target = {
		element,
		ceiling: elementCeiling(element),
		change,
		disconnected: onDetach
			? () => {
					release();
					onDetach();
				}
			: undefined
	};
	const release = () => {
		if (!targets.delete(target) || targets.size > 0) return;
		observer.disconnect();
		documents.delete(document);
	};
	targets.add(target);
	// An animation can be requested for a target that was removed before we
	// subscribed. No removal record will reach this observer in that case.
	// Defer until the caller has stored its release handle; a synchronous
	// reattachment or explicit release must still win.
	if (target.disconnected && !element.isConnected) {
		queueMicrotask(() => {
			if (targets.has(target) && !element.isConnected) target.disconnected?.();
		});
	}
	return release;
}

/** Whether a policy removes a permission available under the earlier policy. */
export function tightens(previous: ResolvedMotion, next: ResolvedMotion): boolean {
	return (previous === 'full' && next !== 'full') || (previous === 'reduced' && next === 'none');
}
