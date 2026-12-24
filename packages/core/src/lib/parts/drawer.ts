// @kneadui/core/drawer: Drawer and BottomSheet (Drawer with side="bottom") on their own sub-path
// (AD-20), the same components as the root export.
export { default as Drawer } from '../components/Drawer.svelte';
export type { DrawerProps, DrawerCloseReason, DrawerSide } from '../components/Drawer.svelte';
export { default as BottomSheet } from '../components/BottomSheet.svelte';
