import assert from 'node:assert/strict';
import { test } from 'node:test';
import { observeElementCeiling, tightens } from '../src/lib/motion/ceiling.ts';
import type { ResolvedMotion } from '../src/lib/types.ts';

/** DOM-shaped fixtures exercise subscription ownership without requiring a DOM library in Node. */
function environment() {
	class Observer {
		static instances: Observer[] = [];
		active = false;
		options: MutationObserverInit | undefined;
		private callback: (records: MutationRecord[]) => void;
		constructor(callback: (records: MutationRecord[]) => void) {
			this.callback = callback;
			Observer.instances.push(this);
		}
		observe(_document: Document, options: MutationObserverInit) {
			this.active = true;
			this.options = options;
		}
		disconnect() {
			this.active = false;
		}
		deliver(records: MutationRecord[]) {
			if (this.active) this.callback(records);
		}
	}
	const document = { defaultView: { MutationObserver: Observer } } as unknown as Document;
	class Target {
		ownerDocument = document;
		isConnected = true;
		parentElement: Target | null = null;
		attributes = new Map<string, string>();
		closest(selector: string): Target | null {
			assert.equal(selector, '[data-knead-theme][data-motion]');
			if (this.attributes.has('data-knead-theme') && this.attributes.has('data-motion'))
				return this;
			return this.parentElement?.closest(selector) ?? null;
		}
		getAttribute(name: string) {
			return this.attributes.get(name) ?? null;
		}
		contains(target: Target): boolean {
			return (
				target === this || (target.parentElement !== null && this.contains(target.parentElement))
			);
		}
	}
	function element(parent?: Target, policy?: ResolvedMotion) {
		const node = new Target();
		node.parentElement = parent ?? null;
		if (policy) {
			node.attributes.set('data-knead-theme', '');
			node.attributes.set('data-motion', policy);
		}
		return node;
	}
	const asElement = (node: Target) => node as unknown as Element;
	function change(node: Target, policy: ResolvedMotion) {
		node.attributes.set('data-motion', policy);
		deliver({ type: 'attributes', target: node } as unknown as MutationRecord);
	}
	function deliver(record: MutationRecord) {
		for (const observer of Observer.instances) observer.deliver([record]);
	}
	function move(node: Target, parent: Target) {
		const previous = node.parentElement;
		node.parentElement = parent;
		deliver({
			type: 'childList',
			target: previous,
			addedNodes: [node],
			removedNodes: [node]
		} as unknown as MutationRecord);
	}
	return { Observer, element, asElement, change, move, deliver };
}

test('one document observer follows only affected targets and releases the last subscription', () => {
	const env = environment();
	const a = env.element(undefined, 'full');
	const b = env.element(undefined, 'full');
	const one = env.element(a);
	const two = env.element(b);
	const seenA: ResolvedMotion[] = [];
	const seenB: ResolvedMotion[] = [];
	const releaseA = observeElementCeiling(env.asElement(one), (next) => seenA.push(next));
	const releaseB = observeElementCeiling(env.asElement(two), (next) => seenB.push(next));
	assert.equal(env.Observer.instances.length, 1);
	assert.deepEqual(env.Observer.instances[0].options?.attributeFilter, [
		'data-knead-theme',
		'data-motion'
	]);
	env.change(a, 'reduced');
	env.change(a, 'reduced');
	assert.deepEqual(seenA, ['reduced']);
	assert.deepEqual(seenB, []);
	releaseA();
	env.change(a, 'none');
	env.change(b, 'none');
	assert.deepEqual(seenA, ['reduced']);
	assert.deepEqual(seenB, ['none']);
	assert.equal(env.Observer.instances[0].active, true);
	releaseB();
	assert.equal(env.Observer.instances[0].active, false);
	const releaseAgain = observeElementCeiling(env.asElement(two), () => {});
	assert.equal(env.Observer.instances.length, 2);
	releaseB(); // an old release cannot disconnect the replacement observer
	assert.equal(env.Observer.instances[1].active, true);
	releaseAgain();
	assert.equal(env.Observer.instances[1].active, false);
});

test('reparenting and nested markers track the actual tightest ceiling', () => {
	const env = environment();
	const free = env.element(undefined, 'full');
	const outer = env.element(undefined, 'none');
	const inner = env.element(outer, 'full');
	const target = env.element(free);
	const seen: ResolvedMotion[] = [];
	const release = observeElementCeiling(env.asElement(target), (next) => seen.push(next));
	env.move(target, inner);
	env.change(inner, 'reduced');
	env.change(inner, 'full');
	assert.deepEqual(seen, ['none']);
	env.change(outer, 'reduced');
	env.move(target, free);
	assert.deepEqual(seen, ['none', 'reduced', 'full']);
	release();
});

test('separate browser documents have separate subscription lifetimes and no server observer', () => {
	const a = environment();
	const b = environment();
	const releaseA = observeElementCeiling(a.asElement(a.element()), () => {});
	const releaseB = observeElementCeiling(b.asElement(b.element()), () => {});
	assert.equal(a.Observer.instances.length, 1);
	assert.equal(b.Observer.instances.length, 1);
	releaseA();
	assert.equal(a.Observer.instances[0].active, false);
	assert.equal(b.Observer.instances[0].active, true);
	releaseB();
	const server = { ownerDocument: { defaultView: null } } as unknown as Element;
	const cleanup = observeElementCeiling(server, () => assert.fail('server observer'));
	cleanup();
});

test('tightening never treats a relaxation or unchanged restriction as a cancellation', () => {
	const rank: Record<ResolvedMotion, number> = { full: 0, reduced: 1, none: 2 };
	const policies = Object.keys(rank) as ResolvedMotion[];
	for (const previous of policies) {
		for (const next of policies)
			assert.equal(tightens(previous, next), rank[next] > rank[previous]);
	}
});

test('a removed transition target releases its observer even without a transition end event', () => {
	const env = environment();
	const parent = env.element(undefined, 'full');
	const target = env.element(parent);
	let detached = 0;
	const release = observeElementCeiling(
		env.asElement(target),
		() => {},
		() => detached++
	);
	env.move(target, env.element(undefined, 'full'));
	assert.equal(detached, 0, 'same-document move keeps observation');
	target.isConnected = false;
	target.parentElement = null;
	env.deliver({
		type: 'childList',
		target: parent,
		addedNodes: [],
		removedNodes: [target]
	} as unknown as MutationRecord);
	assert.equal(detached, 1);
	assert.equal(env.Observer.instances[0].active, false);
	release();
	assert.equal(detached, 1);
});

test('a run registered on an already detached target releases after registration', async () => {
	const env = environment();
	const target = env.element();
	target.isConnected = false;
	let detached = 0;
	const release = observeElementCeiling(
		env.asElement(target),
		() => {},
		() => detached++
	);
	assert.equal(detached, 0, 'registration must return before callbacks');
	await Promise.resolve();
	assert.equal(detached, 1);
	assert.equal(env.Observer.instances[0].active, false);
	release();
	assert.equal(detached, 1);
});

test('a synchronous reattachment or explicit release wins over the initial-detach check', async () => {
	const env = environment();
	const target = env.element();
	target.isConnected = false;
	let detached = 0;
	const release = observeElementCeiling(
		env.asElement(target),
		() => {},
		() => detached++
	);
	target.isConnected = true;
	await Promise.resolve();
	assert.equal(detached, 0);
	assert.equal(env.Observer.instances[0].active, true);
	release();
	target.isConnected = false;
	const releaseAgain = observeElementCeiling(
		env.asElement(target),
		() => {},
		() => detached++
	);
	releaseAgain();
	await Promise.resolve();
	assert.equal(detached, 0);
	assert.equal(env.Observer.instances[1].active, false);
});
