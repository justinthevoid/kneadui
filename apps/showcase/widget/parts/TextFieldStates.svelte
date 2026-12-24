<script lang="ts">
	import { TextField } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	let title = $state('Morning light');
	let subtitle = $state('');
	let search = $state('dusk');
	let email = $state('june@example');
</script>

{#if preview}
	<TextField label="Title" value="Morning light" />
{:else}
	<State name="text" wide><TextField label="Title" bind:value={title} /></State>
	<State name="with description" wide>
		<TextField
			label="Subtitle"
			description="Shown under the title on the print's page."
			bind:value={subtitle}
		/>
	</State>
	<State name="search" wide>
		<TextField label="Search prints" variant="search" bind:value={search} />
	</State>
	<State name="error" wide>
		<TextField
			label="Email"
			type="email"
			error="Add the part after the dot, like example.com."
			bind:value={email}
		/>
	</State>
	<State name="own label" wide>
		<label id="own-label" for="own-label-field">Print name, in the app's own words</label>
		<TextField id="own-label-field" label="Print name" labelledBy="own-label" value="Dusk" />
	</State>
	<State name="disabled" wide>
		<TextField label="Order number" value="KN-0412" disabled />
	</State>
{/if}
