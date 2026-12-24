<script lang="ts">
	import { useMotion } from '@kneadui/core/motion';
	import { animate } from '@kneadui/core/motion/animate';

	interface Props {
		/** An element the page owns, which outlives this component. */
		target: HTMLElement;
		/** Hands the page a function that animates `target`, still callable after unmount. */
		onready: (go: (x: number) => void) => void;
	}
	let { target, onready }: Props = $props();

	const motion = useMotion();

	$effect(() => {
		const element = target;
		onready((x) => {
			animate(motion, element, { x }, { duration: 1.5, ease: 'linear' });
		});
	});
</script>

<span data-testid="borrower">Borrowing the box</span>
