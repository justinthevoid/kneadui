import type { KneadHostPort } from '../host/port.js';

/**
 * Whether the frame takes its height from its content, as an inline card does. Viewport units then
 * measure the card itself, so a list in it is capped by its own size alone.
 */
export const fitsContent = (port: KneadHostPort) =>
	port.displayMode === 'inline' && (port.height === undefined || port.height.kind === 'max');
