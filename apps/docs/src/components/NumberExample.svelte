<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Number, type Outcome } from '@kneadui/core/number';

	let sold = $state.raw<Outcome<number>>({ status: 'confirmed', value: 1200 });

	// The digits roll when the new total is confirmed, not while it is asked for.
	async function refresh() {
		const previous = sold.status === 'confirmed' ? sold.value : (sold.previous ?? 0);
		sold = { status: 'pending', previous, message: 'Counting' };
		await new Promise((done) => setTimeout(done, 700));
		sold = { status: 'confirmed', value: previous + 37 };
	}
</script>

<Number label="Prints sold" outcome={sold} size="l" />
<Button size="sm" disabled={sold.status === 'pending'} onclick={refresh}>Count again</Button>
