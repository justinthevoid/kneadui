---
'@kneadui/core': minor
'@kneadui/host': minor
---

Knead runs inside a Telegram Mini App. `connectTelegramHost()`, from `@kneadui/host/telegram` or `@kneadui/host`, maps Telegram's stable height, safe areas, theme and colours, Back button, haptics, links and CloudStorage view state onto the host port. It offers what the user's Telegram version supports, keeps view state in memory where CloudStorage isn't available, and never loads Telegram's script. The connection also gives the signed launch data, the insets on every side and the live height.

The host port gains the `back` capability and `onBack(handler)`, which takes the host's Back button and returns the release. Only Telegram offers it; every other host reports it unsupported. An adapter may now hold view state in memory (`viewStateInMemory`), where `can('viewState')` stays `false`.

`@kneadui/host/stubs` gains a `telegram` profile, `back()` on every stub, and `createTelegramStub()`, a stand-in for Telegram itself with its version gates and limits.
