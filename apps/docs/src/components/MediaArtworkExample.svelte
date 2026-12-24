<script lang="ts">
	import { MediaArtwork } from '@kneadui/core';
	import { Button } from '@kneadui/core/button';

	// Use your own image's address here.
	const cover =
		'data:image/svg+xml,' +
		encodeURIComponent(
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#2f4858"/><circle cx="4" cy="4" r="2.4" fill="#f2b880"/></svg>'
		);
	let found = $state(true);
</script>

<MediaArtwork
	src={found ? cover : null}
	alt="An orange sun on dark blue"
	decorative={false}
	fallbackLabel="No cover yet"
	size="lg"
/>
<Button size="sm" onclick={() => (found = !found)}>
	{found ? 'Remove the cover' : 'Add the cover'}
</Button>
