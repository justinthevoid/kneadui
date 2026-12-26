<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let { children, ...rest }: HTMLAttributes<HTMLParagraphElement> & { children: Snippet } =
		$props();
</script>

<!-- A muted line beside a part's states: what this host allows, for example. -->
<p class="note" {...rest}>{@render children()}</p>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.note {
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
		font-size: 0.875rem;
	}
</style>
