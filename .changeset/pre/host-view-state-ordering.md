---
'@kneadui/core': patch
---

Serialize view-state patches within one host port, rechecking capability and merging over the latest reported state at dispatch so overlapping whole-state writes cannot lose unrelated keys. Failed reads and writes return the existing failure result without blocking subsequent patches. Preserve literal JSON keys such as __proto__ as own data properties. The shallow patch API is unchanged; independent host frames still require separate coordination.
