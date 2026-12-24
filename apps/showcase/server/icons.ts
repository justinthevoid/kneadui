// The showcase's icons in ChatGPT, inline as data: URIs (the server has no public web address),
// kept small: the tool list must stay under the tunnel's 64 KB line.
//
// ChatGPT takes an entrypoint's icon from the tool's own `icons`, then the server's, and shows the
// server's as the app's logo (OpenAI MCP Extensions, "Entrypoint Icons"). Its sidebar keeps only an
// icon's shape and paints it in its own text colour, so a solid tile shows as a blank square
// (seen 2026-11-14): the tool carries a line drawing on a transparent ground, one colour, on a
// 20 x 20 grid, and the server keeps the full tile for the logo.
//
// A kneaded mound on a board, a
// placeholder until Knead has a brand mark.

/** The app's logo: a cream mound on a dark rounded tile. */
export const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#24221f"/><path d="M128 344c0-96 56-176 128-176s128 80 128 176z" fill="#f4efe6"/><path d="M104 376h304" stroke="#e0a458" stroke-width="28" stroke-linecap="round"/></svg>`;

/** The mound as lines, for the sidebar entry; ChatGPT paints it in its own colour. */
export const moundSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M5 14.5c0-4.4 2.2-8 5-8s5 3.6 5 8" fill="none" stroke="#8e8e93" stroke-width="1.5" stroke-linecap="round"/><path d="M3.5 16.5h13" fill="none" stroke="#8e8e93" stroke-width="1.5" stroke-linecap="round"/></svg>`;

const svgIcon = (svg: string) => ({
	src: `data:image/svg+xml,${encodeURIComponent(svg)}`,
	mimeType: 'image/svg+xml',
	sizes: ['any']
});

/** The server's icons, which ChatGPT shows as the app's logo. */
export const showcaseIcons = [svgIcon(logoSvg)];

/** The entrypoint tool's icon (the sidebar entry). */
export const showcaseToolIcons = [svgIcon(moundSvg)];
