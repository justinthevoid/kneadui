<script lang="ts">
	import { Chip } from '@kneadui/core/chip';

	let unread = $state(false);
	let tags = $state(['Harbour', 'Night']);
</script>

<Chip label="Draft" />
<Chip label="Unread only" selected={unread} onselect={(next) => (unread = next)} />
{#each tags as tag (tag)}
	<Chip label={tag} onremove={() => (tags = tags.filter((one) => one !== tag))} />
{/each}
