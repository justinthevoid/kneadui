<script lang="ts">
	import type { Outcome } from '@kneadui/core';
	import { Button } from '@kneadui/core/button';
	import { Dialog } from '@kneadui/core/dialog';

	let open = $state(false);
	let sent = $state(false);
	let outcome = $state.raw<Outcome>();

	function ask() {
		outcome = undefined;
		open = true;
	}
	// Your app does the work and reports back. The dialog closes on `confirmed`, not on the press.
	async function send() {
		outcome = { status: 'pending', message: 'Sending to the printer…' };
		await new Promise((done) => setTimeout(done, 700));
		outcome = { status: 'confirmed' };
		sent = true;
	}
</script>

<Button onclick={ask}>Send to print</Button>
<span>{sent ? 'Sent' : 'Not sent yet'}</span>
<Dialog
	bind:open
	variant="confirm"
	title="Send 24 prints?"
	description="The printer starts straight away."
	confirmLabel="Send"
	{outcome}
	onconfirm={send}
>
	<p>Matte paper, 8 by 10 inches.</p>
</Dialog>
