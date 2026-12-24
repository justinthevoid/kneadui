import type { MetadataListRow } from '@kneadui/core/metadata-list';

// The roadmap identifies ModelInfo's dl of model facts and Proof's two readouts.
// Use fictional values at the label/value seam, with no owner parsing or state.
export const modelFacts = [
	{ id: 'model', label: 'Model', value: 'fixture/model-v1' },
	{ id: 'description', label: 'Description', value: '' }
] as const satisfies readonly MetadataListRow[];

export const observationFacts = [
	// Input and original dimensions are distinct facts in the pinned ObservationInspector.
	{ id: 'input', label: 'Input dimensions', value: '160 × 100', unit: 'px' },
	{ id: 'original', label: 'Original dimensions', value: '320 × 200', unit: 'px' },
	{ id: 'subject', label: 'Original subject', value: 'Blue vase' }
] as const satisfies readonly MetadataListRow[];

export const proofFacts = [
	{ id: 'seed', label: 'Seed', value: 0, copyLabel: 'Copy seed' },
	{ id: 'elapsed', label: 'Elapsed', value: 0, unit: 'ms' },
	{ id: 'throughput', label: 'Throughput' }
] as const satisfies readonly MetadataListRow[];
