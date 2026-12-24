<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import Trash from '@lucide/svelte/icons/trash-2';

	let saving = $state(false);
	let favourite = $state(false);

	// Your app's save. The button only shows that work is under way.
	async function save() {
		saving = true;
		await new Promise((done) => setTimeout(done, 800));
		saving = false;
	}
</script>

<Button variant="primary" busy={saving} disabled={saving} onclick={save}>Save order</Button>
<Button aria-pressed={favourite} onclick={() => (favourite = !favourite)}>Favourite</Button>
<Button variant="quiet">Cancel</Button>
<Button variant="danger" iconOnly icon={Trash} label="Delete order" />
