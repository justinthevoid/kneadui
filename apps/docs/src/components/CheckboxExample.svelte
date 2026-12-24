<script lang="ts">
	import { Checkbox } from '@kneadui/core/checkbox';

	const pages = ['Cover', 'Contents', 'Index'];
	let chosen = $state<string[]>(['Cover']);
	const all = $derived(chosen.length === pages.length);

	const toggle = (page: string, on: boolean) =>
		(chosen = on ? [...chosen, page] : chosen.filter((one) => one !== page));
</script>

<!-- These choices are local, so each is confirmed at once. -->
<Checkbox
	label="Every page"
	outcome={{ status: 'confirmed', value: all || (chosen.length > 0 ? 'mixed' : false) }}
	onchange={(on) => (chosen = on ? [...pages] : [])}
/>
{#each pages as page (page)}
	<Checkbox
		layout="inline"
		label={page}
		outcome={{ status: 'confirmed', value: chosen.includes(page) }}
		onchange={(on) => toggle(page, on)}
	/>
{/each}
