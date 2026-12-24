<script lang="ts">
	import { Button, Icon } from '@kneadui/core';
	import Bell from '@jis3r/icons/icons/bell';
	import RefreshCw from '@jis3r/icons/icons/refresh-cw';
	import History from '@jis3r/icons/icons/history';
	import Pin from '@lucide/svelte/icons/pin';
	import Plus from '@lucide/svelte/icons/plus';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<Icon icon={Plus} />
	<Icon icon={Pin} />
	<Icon icon={Bell} animated />
	<Icon icon={RefreshCw} animated />
	<Icon icon={History} animated />
{:else}
	<State name="still"><Icon icon={Pin} /><Icon icon={Plus} /></State>
	<State name="animated"><Icon icon={Bell} animated /><Icon icon={RefreshCw} animated /></State>
	<State name="labelled"><Icon icon={Pin} label="Pinned" /></State>
	<State name="in-a-button">
		<Button><Icon icon={Bell} animated />Alerts</Button>
	</State>
{/if}
