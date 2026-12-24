// @kneadui/core/motion: the motion policy and its gates. It imports no animation engine; Motion
// and NumberFlow are reached through @kneadui/core/motion/animate and /motion/number-flow.
export { useMotion, houseMotion, readMotionValues } from './motion.svelte.js';
export type {
	KneadMotion,
	MotionRun,
	MotionTiming,
	MotionValues,
	MotionTransitionFunction
} from './motion.svelte.js';
export type { MotionPreference, ResolvedMotion } from '../types.js';
