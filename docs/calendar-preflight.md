# Calendar preflight (task 0.1)

Date: 2026-12-10

## Selected package

| Item | Value |
| --- | --- |
| Package | `@svar-ui/vue-calendar` (SVAR Vue Calendar, free/open-source edition) |
| Version | `2.7.1` (pinned exactly in `package.json`) |
| License | MIT (`node_modules/@svar-ui/vue-calendar/license.txt`, © XB Software Sp. z o.o) |
| Peer deps | `vue ^3.0.0` |

## License suitability

MIT permits commercial use, modification and redistribution, including closed-source hosted
deployment for the salon. The only obligation is keeping the copyright/license notice with the
distributed code, which the bundled package already satisfies. No PRO license is used.

## Feature constraints of the free edition

- Included: day/week/month views, drag-and-drop create/move/resize, event editor, toolbar,
  context menu, Spanish locale (`@svar-ui/calendar-locales/es`), light/dark (`Willow`/`WillowDark`).
- **Timezone support is PRO-only.** The calendar works with browser-local `Date` objects. The app
  therefore stores UTC instants and converts them to *salon wall-clock* dates before passing them
  to the calendar (and back on save), using the salon timezone from settings. The browser's own
  timezone never affects stored instants.

## SSR verification

Verified on Nuxt 4.6.4, Node 24.18, SSR enabled (default), `nuxt build` + `node .output/server/index.mjs`:

1. A page rendered a server shell and loaded the calendar from a `.client.vue` component.
2. Server HTML contained the shell and no calendar markup (no SSR execution of SVAR code).
3. In Chromium the calendar hydrated and rendered the week view with a test event; no console
   errors or page errors were reported.
4. The calendar code was emitted as its own lazy client chunk (~134 kB), so it is only downloaded
   on pages that render it.

Conclusion: compatible; no incompatibilities to resolve. Use `<ClientOnly>` (with an accessible
server-rendered fallback) or a `.client.vue` component plus lazy loading in the staff
appointment view.
