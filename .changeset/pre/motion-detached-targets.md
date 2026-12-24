---
'@kneadui/core': patch
---

Release active motion runs when their target is detached even if the owning Svelte component stays mounted. WAAPI stops, Motion settles to its latest value, and same-document reparenting within one mutation batch preserves the run. Targets already detached at registration release after the registration microtask unless reattached or explicitly released first. No public API changes.
