# Spec 02: Dashboard and Touchscreen Experience. Requirements

**R2.1** The dashboard shall show a large clock (analog or digital, user choice) readable at 3 m on a 1024x600 display (digital: at least 96 px tall glyphs).
**R2.2** The dashboard shall show today's schedule, upcoming reminders, member profiles with progress rings, assigned tasks, routine progress, and announcements, each as a widget.
**R2.3** Where a parent has configured widget layout, the dashboard shall render widgets in the saved order and visibility.
**R2.4** The dashboard shall make all interactive targets at least 56 px, and child-facing task controls at least 72 px.
**R2.5** When a child taps a task, the dashboard shall mark it complete within 100 ms visually (optimistic) and reconcile with the server result.
**R2.6** If the server rejects or fails a completion, then the dashboard shall revert the visual state and show a non-blocking message.
**R2.7** While the WebSocket is disconnected, the dashboard shall keep showing the last known state, show a "reconnecting" indicator, and retry with bounded exponential backoff.
**R2.8** The dashboard shall support light and dark themes and a configurable accent color, with WCAG AA contrast in each theme.
**R2.9** Where `prefers-reduced-motion` is set, the dashboard shall disable non-essential animation.
**R2.10** The dashboard shall be usable by touch only on the Cast receiver (no keyboard, no hover).
**R2.11** The dashboard shall lay out correctly at 1024x600, 768x1024, 390x844, and 1920x1080.
**R2.12** Where demo mode is on, the dashboard shall use fictional data and display a "Demo" badge.
**R2.13** The dashboard shall prevent screen burn-in on always-on displays by shifting content by a few pixels at a configurable interval.
**R2.14** The dashboard shall never expose parent admin controls without parent authentication (spec 07).
