---
'@kneadui/core': patch
'@kneadui/host': patch
---

The widget board says a change is saved only when the app says so. `WidgetBoard` and `Home` take `layoutOutcome`, the shared `Outcome` of the last layout change, and word the reset's toast, a failure's toast and what is heard from it. Default words change: without `layoutOutcome` the toast says "Home reset" with no "Confirmed", and leaving edit mode says "Done editing." with no "Layout saved." A `Toast` record may leave out `outcome` (`ToastNotice`) when nothing was operated on.

Also: `createWidgetBoardCache` keeps a reset's time and gives it back as `resetAt(form)`; picking a widget up while already editing gives a haptic too; and the host port gains the optional `holdSwipes()`, offered by the Telegram adapter from Bot API 7.7, so a drag can't close the app while the board is edited.
