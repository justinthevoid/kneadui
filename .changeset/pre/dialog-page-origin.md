---
'@kneadui/core': patch
---

Add a `page` size to `Dialog`, up to 70rem by 47.5rem above the host's bottom inset, and an optional `origin`: a function returning the element the dialog opens from. A floating dialog grows from its origin on the house spring and returns to it on closing, with focus handed back at once. Reduced motion fades and none is instant. Without an origin, or when it is gone or hidden, Dialog opens and closes as before. Existing sizes, entrances and inline fallback are unchanged.
