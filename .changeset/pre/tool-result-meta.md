---
'@kneadui/core': minor
'@kneadui/host': minor
---

Tool results from `port.callTool()` and the `toolresult` event now keep the server's `_meta`, the data sent to the frame alone. `port.sendMessage()` takes a `title` with `draft: true`, which ChatGPT shows as the draft's label.
