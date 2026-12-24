// Checked by svelte-check against the built package declarations, not a runtime fixture.
import type { ComponentProps, Snippet } from 'svelte';
import { FileInput } from '@kneadui/core/file-input';
import { Popover } from '@kneadui/core/popover';
import { TextField } from '@kneadui/core/text-field';
import Info from '@lucide/svelte/icons/info';

declare const children: Snippet;
const named: ComponentProps<typeof Popover> = {
	iconOnly: true,
	icon: Info,
	label: 'About',
	children
};
// @ts-expect-error An icon-only trigger can't omit its accessible name.
const unnamed: ComponentProps<typeof Popover> = { iconOnly: true, icon: Info, children };
const outside: ComponentProps<typeof TextField> = { label: 'Title', labelledBy: 'title-label' };
declare const picker: FileInput;
const opens: (entryId?: string) => void = picker.open;
void [named, unnamed, outside, opens];
