// Checked by svelte-check against the built package declarations, not a runtime fixture.
import type { ComponentProps, Snippet } from 'svelte';
import { Button, type ButtonProps } from '@kneadui/core/button';
import Copy from '@lucide/svelte/icons/copy';

interface AppButtonProps extends ButtonProps {
	trackingId?: string;
}
const legacy: AppButtonProps = {
	variant: 'ghost',
	busy: true,
	disabled: false,
	'aria-label': null,
	'aria-labelledby': null
};
const importedWithName: ComponentProps<typeof Button> = { icon: Copy, label: 'Copy' };
declare const children: Snippet;
const importedWithText: ComponentProps<typeof Button> = { icon: Copy, children };
// @ts-expect-error A bare imported icon has neither text nor accessible name.
const unnamedImported: ComponentProps<typeof Button> = { icon: Copy };
const labelled: ComponentProps<typeof Button> = { iconOnly: true, label: 'Copy', icon: Copy };
const legacyNamed: ComponentProps<typeof Button> = { iconOnly: true, 'aria-label': 'Copy' };
const externalName: ComponentProps<typeof Button> = { iconOnly: true, 'aria-labelledby': 'label' };
const dynamicNamed: ComponentProps<typeof Button> = {
	iconOnly: Math.random() > 0.5,
	label: 'Copy'
};
// @ts-expect-error An icon-only button cannot omit its accessible naming prop.
const unnamed: ComponentProps<typeof Button> = { iconOnly: true, icon: Copy };
// @ts-expect-error A dynamic icon-only flag must be named too.
const unnamedDynamic: ComponentProps<typeof Button> = { iconOnly: Math.random() > 0.5 };
void [
	legacy,
	labelled,
	legacyNamed,
	externalName,
	dynamicNamed,
	unnamed,
	unnamedDynamic,
	unnamedImported,
	importedWithName,
	importedWithText
];
