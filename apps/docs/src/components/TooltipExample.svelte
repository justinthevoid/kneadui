<script lang="ts">
	import { Icon } from '@kneadui/core/icon';
	import { Tooltip } from '@kneadui/core/tooltip';
	import Copy from '@lucide/svelte/icons/copy';

	let copied = $state(0);
</script>

<Tooltip
	label="Copy address"
	text="Copies the delivery address as plain text."
	iconOnly
	onclick={() => copied++}
>
	{#snippet trigger()}<Icon icon={Copy} size={18} />{/snippet}
</Tooltip>
<span>Copied {copied} times</span>
