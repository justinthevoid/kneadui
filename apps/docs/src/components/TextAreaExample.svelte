<script lang="ts">
	import { TextArea } from '@kneadui/core/text-area';

	let caption = $state('');
</script>

<TextArea
	label="Caption"
	description="It grows to six lines, then scrolls."
	bind:value={caption}
	minRows={2}
	maxRows={6}
/>
<span>{caption.length} characters</span>
