<script lang="ts">
	import { Button, Card } from '@kneadui/core';
</script>

<Card title="Button" meta="Knead's Button in its main states">
	<div class="groups">
		<div class="group" role="group" aria-label="Variants">
			<p class="label" aria-hidden="true">Variants</p>
			<div class="row">
				<Button variant="primary">Primary</Button>
				<Button variant="secondary">Secondary</Button>
				<Button variant="quiet">Quiet</Button>
			</div>
		</div>
		<div class="group" role="group" aria-label="Sizes">
			<p class="label" aria-hidden="true">Sizes</p>
			<div class="row">
				<Button size="sm">Small</Button>
				<Button size="md">Medium</Button>
				<Button size="lg">Large</Button>
			</div>
		</div>
		<div class="group" role="group" aria-label="States">
			<p class="label" aria-hidden="true">States</p>
			<div class="row">
				<Button variant="primary" disabled>Disabled</Button>
				<Button variant="primary" busy>Busy</Button>
			</div>
		</div>
	</div>
</Card>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.groups {
		display: grid;
		gap: var(--knead-space-3, 0.75rem);
	}

	.group {
		display: grid;
		gap: var(--knead-space-2, 0.5rem);
	}

	.label {
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
		font-size: 0.85rem;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--knead-space-2, 0.5rem);
	}
</style>
