<script lang="ts">
	import { CodeBlock } from '@kneadui/core/code-block';

	const reply = JSON.stringify(
		{ order: 1042, paper: 'matte', sheets: Array.from({ length: 12 }, (_, sheet) => sheet + 1) },
		null,
		2
	);
</script>

<CodeBlock label="Reply from the printer" text={reply} maxHeight="10rem" />
