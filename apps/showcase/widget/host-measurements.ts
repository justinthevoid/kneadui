import type { KneadHostPort, KneadHostSize } from '@kneadui/core/host';

/** Only the named, measurement-relevant fields cross the user-controlled export boundary. */
type ReportPort = Pick<
	KneadHostPort,
	| 'width'
	| 'height'
	| 'theme'
	| 'bottomInset'
	| 'displayMode'
	| 'displayModes'
	| 'capabilities'
	| 'colors'
>;
type Box = { width: number; height: number };
export interface HostMeasurementInput {
	port: ReportPort;
	host?: { name: string; version: string };
	build: { coreVersion: string; revision: string | null };
	measured: Box;
	reportedInset: unknown;
	reportedTheme: unknown;
	reportedMode: unknown;
	reportedModes: unknown;
	browser: {
		viewport: Box;
		screen: Box;
		devicePixelRatio: number;
		visualViewport: (Box & { scale: number }) | null;
		popover: boolean;
		anchors: boolean;
		transitions: boolean;
		reducedMotion: boolean;
	};
	capturedAt: string;
}

const nonnegative = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const positive = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
const box = ({ width, height }: Box) => ({ width: positive(width), height: positive(height) });
const size = (value: KneadHostSize | undefined) =>
	value ? { kind: value.kind, px: nonnegative(value.px) } : null;
const isDisplayMode = (value: unknown): value is 'inline' | 'fullscreen' | 'pip' =>
	value === 'inline' || value === 'fullscreen' || value === 'pip';
const shortLabel = (value: string) => value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 128);

export function hostMeasurementReport(input: HostMeasurementInput): string {
	const { port, host, build, measured, browser } = input;
	const visual = browser.visualViewport;
	return JSON.stringify(
		{
			schema: 'knead.host-measurement.v1',
			capturedAt: input.capturedAt,
			build: { coreVersion: build.coreVersion, showcaseRevision: build.revision },
			host: host ? { name: shortLabel(host.name), version: shortLabel(host.version) } : null,
			effectiveMode: port.displayMode,
			effectiveModes: [...port.displayModes],
			reportedMode: isDisplayMode(input.reportedMode) ? input.reportedMode : null,
			reportedModes: Array.isArray(input.reportedModes)
				? input.reportedModes.filter(isDisplayMode)
				: null,
			theme: port.theme,
			reportedTheme:
				input.reportedTheme === 'light' || input.reportedTheme === 'dark'
					? input.reportedTheme
					: null,
			colourRoles: Object.keys(port.colors).sort(),
			capabilities: [...port.capabilities],
			width: size(port.width),
			height: size(port.height),
			measuredRootCssPx: box(measured),
			reportedBottomInsetCssPx: nonnegative(input.reportedInset),
			effectiveBottomInsetCssPx: nonnegative(port.bottomInset),
			browser: {
				layoutViewportCssPx: box(browser.viewport),
				screenCssPx: box(browser.screen),
				devicePixelRatio: positive(browser.devicePixelRatio),
				visualViewport: visual ? { ...box(visual), scale: positive(visual.scale) } : null,
				features: {
					popover: browser.popover,
					anchors: browser.anchors,
					viewTransitions: browser.transitions,
					reducedMotion: browser.reducedMotion
				}
			},
			nativeComposerOverlap: 'not observed',
			manualInteractionAndPersistence: 'not observed'
		},
		null,
		2
	);
}
