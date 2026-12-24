import { fullTile } from '../widget/board.ts';
import { catalog } from '../widget/catalog.ts';

// Synthetic test geometry only. Historical host stubs retain their exact dimensions.
// At 996px height, the existing gallery allocates 716px to the board above the inset;
// four rows of full tiles fit. Give the current catalog enough width for these rows.
// A growing catalog must not silently turn preview/color/detail-only checks into compact tests.
const horizontalChrome = 32;
const gap = 12;
export const fullPreviewFrame = {
	width: Math.max(
		2360,
		horizontalChrome + Math.ceil(catalog.length / 4) * (fullTile.width + gap) - gap
	),
	height: 996
};
export const fullPreviewViewport = { width: fullPreviewFrame.width + 8, height: 1010 };
export const fullPreviewQuery =
	'maxWidth=' + fullPreviewFrame.width + '&maxHeight=' + fullPreviewFrame.height;
