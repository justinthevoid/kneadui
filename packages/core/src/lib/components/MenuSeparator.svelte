<script module lang="ts">
	export interface MenuSeparatorProps {
		class?: string;
	}
</script>

<script lang="ts">
	// A rule between groups of a Menu's items.
	import { DropdownMenu as BitsMenu } from 'bits-ui';

	let { class: className = '' }: MenuSeparatorProps = $props();
</script>

<BitsMenu.Separator>
	{#snippet child({ props })}
		<div
			{...props}
			class={['knead-menu-separator', className]}
			data-knead="menu-separator"
			data-part="separator"
		></div>
	{/snippet}
</BitsMenu.Separator>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-menu-separator {
			block-size: 1px;
			margin-block: var(--knead-space-1, 0.25rem);
			margin-inline: var(--knead-space-2, 0.5rem);
			background-color: var(--knead-rule, #0000001f);
		}
		@media (forced-colors: active) {
			.knead-menu-separator {
				background-color: CanvasText;
			}
		}
	}
</style>
