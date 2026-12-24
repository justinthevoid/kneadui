<script lang="ts">
	import { Disclosure } from '@kneadui/core/disclosure';

	let open = $state(false);
</script>

<Disclosure label="Delivery details" bind:open>
	<p>Left with a neighbour at number 12.</p>
</Disclosure>
<span>{open ? 'Open' : 'Closed'}</span>
