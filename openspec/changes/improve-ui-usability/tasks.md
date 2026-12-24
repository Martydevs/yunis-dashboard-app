# Tasks

## 1. Layout & Overflow Fix (`HoursEditor.vue`)

- [x] 1.1 Refactor [HoursEditor.vue](file:///c:/Users/tmdev/dev/yunis-dashboard-app/app/components/settings/HoursEditor.vue) to replace fixed `w-36` widths with responsive sizing (`min-w-[11.5rem]`, `sm:w-48`, `min-w-0 flex-1` on `<input type="time" step="900">`, `shrink-0` on labels and remove button) so 12-hour `es-MX` values and Chromium's clock indicator never overlap the remove button.
- [x] 1.2 Add a subtle visual connector (`–` / `a`) between opening and closing inputs, apply destructive hover styling to the remove button (`hover:bg-error/10 hover:text-error`), and move `+ Agregar intervalo` directly beneath the day's intervals to remove dead horizontal space.
- [x] 1.3 Track stable local row keys (`uid`) instead of array indices so removing a middle interval does not reuse DOM state from another row.

## 2. Open/Closed Toggle & Snapshot Restore

- [x] 2.1 Add an accessible open/closed toggle (`toggle toggle-sm toggle-primary`, `aria-label="Abierto el ${day.label}"`) per weekday row with distinct visual styling for closed days using semantic theme tokens.
- [x] 2.2 Snapshot a day's intervals in a local map when toggled off so toggling it back on restores them; default to `10:00`–`19:00` when toggling on a day with no snapshot.

## 3. Quick Copy Schedule to Other Days *(Primary Feature)*

- [x] 3.1 Add a keyboard-accessible **`Copiar horario`** control on open days with quick presets (**Lunes a viernes**, **Todos los días**) and individual weekday checkboxes + **Aplicar** action.
- [x] 3.2 Deep-clone the source day's intervals with fresh target `weekday` values and local `uid` keys; disable copying when a day is closed or has validation errors.
- [x] 3.3 Announce completed copy actions via an accessible live region (`role="status"`). Keep changes in the form draft until the user clicks **Guardar ajustes**.

## 4. Client-Side Inline Validation

- [x] 4.1 Implement pure `computed` validation matching `server/api/admin/settings.put.ts` (`closesMin > opensMin`, `closesMin < 24 * 60`, no overlapping intervals on the same day) and guard empty/cleared time inputs.
- [x] 4.2 Display inline Spanish validation messages with `input-error`, `aria-invalid`, and `aria-describedby` on offending intervals/days.
- [x] 4.3 Prevent submitting invalid hours in [SalonSettingsForm.vue](file:///c:/Users/tmdev/dev/yunis-dashboard-app/app/components/settings/SalonSettingsForm.vue) (e.g., via explicit validity check/emit or error focus) with clear inline feedback.

## 5. Verification

- [x] 5.1 Add Playwright tests in `test/e2e/settings-hours.spec.ts` covering zero bounding-box overlap between time inputs and remove buttons, zero horizontal overflow, quick copy (L–V, todos, custom selection), open/closed toggle snapshot restore, inline validation, and `axe-core` WCAG 2.1 AA checks in both `yunis` and `yunis-dark` across desktop and mobile viewports.
- [x] 5.2 Run `bun run typecheck` and `bun run test:unit` and verify they pass.
- [x] 5.3 Run `bunx playwright test test/e2e/settings-hours.spec.ts` and `bun run test:ux` (inspecting generated `/panel/ajustes` screenshots in both themes and viewports).
- [x] 5.4 Manually verify saving and reloading modified hours on `/panel/ajustes`.
