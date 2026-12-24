<script lang="ts">
	import type { Outcome } from '@kneadui/core';
	import { Switch } from '@kneadui/core/switch';

	let reminders = $state.raw<Outcome<boolean>>({ status: 'confirmed', value: false });

	// Ask, wait, then show what the save reported.
	async function change(proposed: boolean) {
		reminders = { status: 'pending', previous: !proposed, proposed };
		await new Promise((done) => setTimeout(done, 700));
		reminders = { status: 'confirmed', value: proposed };
	}
</script>

<Switch
	label="Email reminders"
	description="One on the morning a print is due."
	outcome={reminders}
	onchange={change}
/>
