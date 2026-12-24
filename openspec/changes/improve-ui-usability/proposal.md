# Proposal

## Why

The dashboard works end-to-end, but several UI and usability friction points slow down daily salon management and create visual defects. On `/panel/ajustes`, the **Horario de atención** section (`app/components/settings/HoursEditor.vue`) suffers from a cramped fixed width (`w-36`) that causes native `es-MX` 12-hour `input[type="time"]` controls (`12 : 00  p.m.`) and their clock picker indicator to overflow directly onto the remove (`Trash2`) button. In addition, configuring weekly hours is repetitive because there is no quick way to copy a day's schedule to other days, and invalid or overlapping intervals are only caught after submitting the form to the server.

Starting a dedicated `improve-ui-usability` OpenSpec change provides a structured home for iterative visual and usability improvements across the app, beginning with **Horario de atención** on `/panel/ajustes`.

## What Changes

- **Fix time-input layout and overflow in `HoursEditor.vue`**:
  - Keep native `<input type="time" step="900">` controls, but replace fixed `w-36` widths with responsive sizing that accommodates 12-hour `es-MX` formatting and the native picker icon without clipping or overlapping adjacent controls.
  - Ensure the remove button uses `shrink-0` and clear destructive hover feedback (`hover:bg-error/10 hover:text-error`), and place `+ Intervalo` alongside the day's intervals instead of stranding it at the far right edge of a wide card.
- **Add quick copy of a day's schedule to other days** *(primary usability feature)*:
  - Allow administrators to copy any open day's intervals to other days in one action (e.g., **Lunes–Viernes**, **Todos los días**, or individual target days via a compact popover/menu) so identical schedules do not have to be edited row by row.
- **Add client-side inline validation**:
  - Mirror the server rules from `server/api/admin/settings.put.ts` directly inside `HoursEditor.vue` (`closesMin > opensMin`, `closesMin < 24 * 60`, no overlapping intervals on the same day).
  - Show inline Spanish error messages with `aria-invalid` and `aria-describedby`, and prevent submitting invalid hours from `SalonSettingsForm.vue` (or surface clear inline guidance).
- **Add open/closed day toggle**:
  - Provide an accessible toggle per day that clearly distinguishes open vs. closed days visually while preserving a day's previous intervals during the current editing session if toggled off and back on.
- **Expand automated verification**:
  - Add Playwright coverage (`test/e2e/settings-hours.spec.ts`) checking zero bounding-box overlap, zero horizontal overflow, quick copy, inline validation, open/closed toggling, and WCAG 2.1 AA compliance in both `yunis` and `yunis-dark` themes across desktop and mobile viewports.

### Out of Scope / Assumptions

- **Backend API & database schema**: No changes to `server/api/admin/settings.put.ts`, `server/lib/salon.ts`, or database tables; existing `BusinessHoursDto` (`weekday`, `opensMin`, `closesMin`) contracts remain unchanged.
- **Custom non-native time pickers**: Native `<input type="time" step="900">` is explicitly kept (improved via layout and sizing).
- **Route renaming**: The route remains `/panel/ajustes` (Spanish UI convention).
- **Other pages**: Subsequent UI/usability slices for other views will be added to this change or follow-up changes separately.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-experience`: Add requirements for non-overlapping weekly business-hours controls, quick copying of a day's schedule to other days, clear open/closed day states, and client-side inline validation matching server rules.

## Impact

- **Panel UI**: `app/components/settings/HoursEditor.vue` and minimal validation integration in `app/components/settings/SalonSettingsForm.vue` (keeping the existing `defineModel<BusinessHoursDto[]>()` contract intact).
- **Tests**: New `test/e2e/settings-hours.spec.ts` and existing UX audit (`bun run test:ux`) coverage for `/panel/ajustes`.
- **Dependencies / DB**: No new dependencies and no database migrations required.
