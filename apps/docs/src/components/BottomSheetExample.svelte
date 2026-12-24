<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Drawer } from '@kneadui/core/drawer';

	let open = $state(false);
	let copied = $state(false);

	function copy() {
		copied = true;
		open = false;
	}
</script>

<!-- What BottomSheet did, under its new name. -->
<Button onclick={() => (open = true)}>Share</Button>
<span>{copied ? 'Link copied' : ''}</span>
<Drawer bind:open title="Share this album" side="bottom">
	<p>Anyone with the link can look at it.</p>
	{#snippet actions()}<Button onclick={copy}>Copy link</Button>{/snippet}
</Drawer>
