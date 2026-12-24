<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Skeleton } from '@kneadui/core/skeleton';

	let loading = $state(true);
</script>

{#if loading}
	<Skeleton lines={3} label="Loading the order" />
{:else}
	<p>Two prints and a frame, packed this morning.</p>
{/if}
<Button size="sm" onclick={() => (loading = !loading)}>
	{loading ? 'Finish loading' : 'Load again'}
</Button>
