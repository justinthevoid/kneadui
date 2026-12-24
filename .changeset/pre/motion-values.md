---
'@kneadui/theme-knead': minor
'@kneadui/core': minor
---

**DESIGN.md's motion, and reduced as quick fades.** theme-knead gains the motion values: `--knead-duration-medium` and `-slow`, `--knead-stagger`, the house `--knead-ease`, the spring (`--knead-spring-duration`, `-bounce`, `-css`), the lift, edit mode's jiggle, long press, drag threshold and reflow dwell; `--knead-duration-normal` follows medium (240ms, was 200ms), and the character variants set the new names. Under `reduced` every movement is now a 120ms opacity fade or an instant change instead of no animation: structure.css keeps only opacity transitions at 120ms, `motion.transition` fades, `play` plays only the opacity, and Motion's `animate` fades opacity and jumps the rest; NumberFlow stays instant. `none` is still. A tightening policy mid-run ends everything at its end state. `useMotion()` gains `fades`, `values()` and `jiggle()` (edit mode's one loop); `readMotionValues`, `houseMotion` and `MotionValues` are exported from `@kneadui/core/motion`. `animate` springs with the house spring when given no duration or type, and NumberFlow rolls over the slow duration.
