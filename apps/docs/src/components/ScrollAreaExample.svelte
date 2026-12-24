<script lang="ts">
	import { ScrollArea } from '@kneadui/core/scroll-area';

	const lines = Array.from({ length: 20 }, (_, index) => `Sheet ${index + 1} printed`);
</script>

<ScrollArea label="Print log" maxHeight="10rem">
	<ul>
		{#each lines as line (line)}<li>{line}</li>{/each}
	</ul>
</ScrollArea>
