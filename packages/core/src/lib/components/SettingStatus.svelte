<script lang="ts">
	let {
		id,
		status,
		caption
	}: { id: string; status: 'pending' | 'confirmed' | 'failed'; caption: string } = $props();
</script>

<p {id} role="status" aria-atomic="true" data-part="outcome" data-state={status} class="status">
	{caption}
</p>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.status {
			margin: 0;
			font-size: max(0.8rem, var(--knead-type-meta-size, 0.8rem));
			line-height: 1.5;
			color: var(--knead-text, #292620);
			overflow-wrap: anywhere;
			min-inline-size: 0;
		}
		.status:not(:empty) {
			border-inline-start: 2px solid var(--knead-tone-info-edge, currentColor);
			padding-inline-start: var(--knead-space-2, 0.5rem);
		}
		.status[data-state='failed']:not(:empty) {
			border-inline-start-color: var(--knead-tone-danger-edge, currentColor);
		}
		.status:empty {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
</style>
