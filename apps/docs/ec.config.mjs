// Code blocks in Knead's colours: a resting surface, a hairline, and quiet, warm syntax colours.
import { defineEcConfig } from '@astrojs/starlight/expressive-code';

export default defineEcConfig({
	// Long lines wrap, so code never needs a scroll region of its own.
	defaultProps: { wrap: true },
	themes: ['vitesse-dark', 'vitesse-light'],
	useStarlightDarkModeSwitch: true,
	useStarlightUiThemeColors: false,
	minSyntaxHighlightingColorContrast: 5.5,
	styleOverrides: {
		borderRadius: 'var(--knead-radius-element)',
		borderColor: 'var(--knead-border)',
		codeBackground: 'var(--knead-surface-resting)',
		codeFontFamily: 'var(--knead-font-mono)',
		codeFontSize: '0.8125rem',
		uiFontFamily: 'var(--knead-font-sans)',
		uiFontSize: '0.8125rem',
		codePaddingInline: '1.25rem',
		focusBorder: 'var(--knead-focus)',
		frames: {
			editorBackground: 'var(--knead-surface-resting)',
			terminalBackground: 'var(--knead-surface-resting)',
			editorTabBarBackground: 'transparent',
			editorTabBarBorderColor: 'transparent',
			editorTabBarBorderBottomColor: 'var(--knead-rule)',
			editorActiveTabBackground: 'transparent',
			editorActiveTabBorderColor: 'transparent',
			editorActiveTabIndicatorTopColor: 'transparent',
			editorActiveTabIndicatorBottomColor: 'var(--knead-text)',
			editorActiveTabForeground: 'var(--knead-text)',
			terminalTitlebarBackground: 'transparent',
			terminalTitlebarBorderBottomColor: 'var(--knead-rule)',
			terminalTitlebarForeground: 'var(--knead-text-secondary)',
			frameBoxShadowCssValue: 'none'
		}
	}
});
