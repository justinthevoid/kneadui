<script lang="ts">
	// A whole-page template in the middle of a longer page. The board counts its height from the top
	// of the page, so this host reports the page as ending `height` below where the example starts.
	import { createKneadHost, setKneadHost, type KneadViewState } from '@kneadui/core/host';
	import type { Snippet } from 'svelte';

	let { height, children }: { height: number; children: Snippet } = $props();
	let top = $state<number>();
	let kept = $state.raw<KneadViewState>({});

	const { port } = createKneadHost({
		report: () => ({
			displayMode: 'fullscreen',
			viewState: kept,
			height: { kind: 'exact', px: (top ?? 0) + height }
		}),
		capabilities: () => ({ floatingPanels: true, viewState: true }),
		async saveViewState(state) {
			kept = state;
		}
	});
	setKneadHost(port);

	function place(node: HTMLElement) {
		const measure = () =>
			(top = Math.round(
				node.getBoundingClientRect().top - document.documentElement.getBoundingClientRect().top
			));
		const sizes = new ResizeObserver(measure);
		sizes.observe(document.body);
		measure();
		return () => sizes.disconnect();
	}
</script>

<div {@attach place}>{@render children()}</div>
