// @kneadui/core/icon: Icon on its own sub-path (AD-20), the same component as the root export.
// The entry imports no icon set and no motion engine: an app imports each icon it draws, from
// @lucide/svelte/icons/<name> or @jis3r/icons/icons/<name>, and passes it to Icon.
export { default as Icon } from '../components/Icon.svelte';
export type { IconProps } from '../components/Icon.svelte';
