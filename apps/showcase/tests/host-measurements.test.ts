import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostMeasurementReport, type HostMeasurementInput } from '../widget/host-measurements.ts';

test('the shareable report uses an explicit projection and unknown measurements are null', () => {
	const input: HostMeasurementInput = {
		port: {
			width: undefined,
			height: { kind: 'measured', px: 0 },
			theme: 'dark',
			bottomInset: 0,
			displayMode: 'inline',
			displayModes: ['inline'],
			capabilities: [],
			colors: { text: '#fff' }
		},
		host: { name: 'Example\nhost', version: '1' },
		build: { coreVersion: 'test', revision: null },
		measured: { width: NaN, height: 600 },
		reportedInset: undefined,
		reportedTheme: 'unrecognized',
		reportedMode: undefined,
		reportedModes: undefined,
		browser: {
			viewport: { width: 400, height: 600 },
			screen: { width: 800, height: 900 },
			devicePixelRatio: 2,
			visualViewport: null,
			popover: true,
			anchors: false,
			transitions: false,
			reducedMotion: true
		},
		capturedAt: '2026-12-13T00:00:00.000Z'
	};
	const report = JSON.parse(
		hostMeasurementReport({
			...input,
			...{ raw: { secret: 'do not share' }, viewState: { secret: 'do not share' } }
		})
	);
	assert.equal(report.host.name, 'Examplehost');
	assert.equal(report.width, null);
	assert.deepEqual(report.height, { kind: 'measured', px: 0 });
	assert.equal(report.effectiveMode, 'inline');
	assert.deepEqual(report.effectiveModes, ['inline']);
	assert.equal(report.reportedMode, null);
	assert.equal(report.reportedModes, null);
	assert.deepEqual(report.measuredRootCssPx, { width: null, height: 600 });
	assert.equal(report.reportedBottomInsetCssPx, null);
	assert.equal(report.effectiveBottomInsetCssPx, 0);
	assert.equal(report.reportedTheme, null);
	assert.deepEqual(report.colourRoles, ['text']);
	assert.equal(report.browser.visualViewport, null);
	assert.equal(report.nativeComposerOverlap, 'not observed');
	assert.ok(!JSON.stringify(report).includes('do not share'));
	const explicit = JSON.parse(
		hostMeasurementReport({
			...input,
			port: { ...input.port, width: { kind: 'max', px: 0 } },
			reportedMode: 'pip',
			reportedModes: ['pip', 'inline', 'private-mode']
		})
	);
	assert.deepEqual(explicit.width, { kind: 'max', px: 0 });
	assert.equal(explicit.reportedMode, 'pip');
	assert.deepEqual(explicit.reportedModes, ['pip', 'inline']);
	assert.deepEqual(explicit.effectiveModes, ['inline']);
	assert.deepEqual(
		JSON.parse(hostMeasurementReport({ ...input, reportedModes: [] })).reportedModes,
		[]
	);
});
