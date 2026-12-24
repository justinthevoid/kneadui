<script lang="ts">
	import { CodeBlock } from '@kneadui/core/code-block';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
	const scene = '{\n  "scene": "Studio",\n  "take": 0\n}';
	let requested = $state(false);
</script>

{#if preview}
	<code>{'{ "take": 0 }'}</code>
{:else}
	<State name="literal text" wide>
		<CodeBlock label="Scene JSON" text={scene} />
	</State>
	<State name="copy intent" wide>
		<CodeBlock
			label="Writer packet"
			text={'Writer packet\n\n' + 'Review the reference.\n'.repeat(10)}
			maxHeight="8rem"
			oncopy={() => (requested = true)}
		/>
		<span role="status">
			{#if requested}Clipboard unavailable. Use Select text to copy manually.{/if}
		</span>
	</State>
{/if}
