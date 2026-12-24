# Design

## Context

In [HoursEditor.vue](file:///c:/Users/tmdev/dev/yunis-dashboard-app/app/components/settings/HoursEditor.vue), each interval row currently renders:

```html
<label class="input input-sm w-36">
  <span class="label">Abre</span>
  <input type="time" step="900" ...>
</label>
<label class="input input-sm w-36">
  <span class="label">Cierra</span>
  <input type="time" step="900" ...>
</label>
<button type="button" class="btn btn-ghost btn-sm btn-square" ...>
  <Trash2 aria-hidden="true" />
</button>
```

### Root Cause of Visual Overlap

1. `w-36` (`144px`) is narrower than the rendered width of `<span class="label">Cierra</span>` + a 12-hour `es-MX` `<input type="time">` value (`12 : 00  p.m.`) + Chromium's `::-webkit-calendar-picker-indicator` clock icon.
2. In dark mode (`yunis-dark`), the overflowing white clock indicator sits directly on top of the white `<Trash2 />` icon.
3. On desktop widths, `+ Intervalo` sits on the far right edge of the row (`justify` via `flex-1` on the middle column), creating a wide empty gap between the time fields and the add action.

## Decisions

### 1. Keep Native `<input type="time" step="900">` With Flexible Sizing

- Retain native `<input type="time" step="900">` for built-in mobile pickers, keyboard input, and zero added dependencies.
- Remove fixed `w-36`. Size each `label.input` so 12-hour `es-MX` values and the picker icon always fit comfortably without clipping:
  - Container: `flex flex-wrap items-center gap-2` (or responsive grid on narrow viewports).
  - Time wrapper: `input input-sm min-w-[11.5rem] flex-1 sm:flex-none sm:w-48` with `<span class="label shrink-0">` and `<input class="min-w-0 flex-1">`.
  - Remove button: `shrink-0` with subtle destructive hover (`hover:bg-error/10 hover:text-error`).
  - Add a subtle connector (`–` or `a`, `aria-hidden="true"`) between open and close inputs.
- Verify via Playwright bounding-box checks that no `input[type="time"]` or its wrapping `<label>` overlaps the remove button in both `yunis` and `yunis-dark` at desktop (`1280px`) and mobile (`390px`).

### 2. Grouped Day-Row Layout & Open/Closed Toggle

Each weekday card (Monday-first order: `[1, 2, 3, 4, 5, 6, 0]`) uses a balanced responsive layout:

- **Header / left column**:
  - Accessible toggle (`checkbox` styled as daisyUI `toggle toggle-sm toggle-primary`, `aria-label="Abierto el ${day.label}"`).
  - Day label (`Lunes`, `Martes`, …) and subtle `"Cerrado"` badge/text when inactive.
- **Intervals & actions column**:
  - Stacked interval rows with stable local keys (attach a local monotonic `uid` instead of array index when removing middle intervals).
  - Place `+ Agregar intervalo` directly beneath the day's intervals rather than pinned to the far right edge of the row.
  - Use semantic surface tokens (`bg-base-200`, `border-base-300`, `text-muted-content`) so closed days look visibly quieter while keeping WCAG AA contrast in both themes.
- **Snapshot preservation on toggle**:
  - Store a day's last intervals in a local map (`Map<number, BusinessHoursDto[]>`) when toggled off, so accidentally turning a day off and back on restores its intervals instead of discarding them.
  - If a day had no previous intervals, toggling it on adds a default `10:00`–`19:00` interval.

### 3. Quick Copy Schedule to Other Days *(Primary Feature)*

Provide a low-friction copy control on every open day (hidden or disabled when a day has no intervals, or disabled when the source day has validation errors):

- A compact **`Copiar horario`** button (`Copy` icon from `@lucide/vue`, `btn btn-ghost btn-sm`) opening a lightweight inline panel/menu (keyboard accessible, closes on `Escape` or outside click) offering:
  - **Quick presets**:
    - `Lunes a viernes` (copies source day's intervals to weekdays `1, 2, 3, 4, 5`, excluding source day if desired or replacing uniformly).
    - `Todos los días` (copies to `0..6`).
  - **Optional fine-grained selection**: checkboxes for individual target weekdays (excluding the source day) plus an `Aplicar` button.
- Copying performs a deep clone of the source day's `{ opensMin, closesMin }` intervals into each selected target day with fresh `weekday` values and fresh local `uid` keys.
- Emit/show a subtle live-region status message (`role="status"`), e.g., `"Horario del Lunes copiado a Lunes–Viernes."` so keyboard and screen-reader users get immediate confirmation.
- Copying never saves to the server automatically; changes remain part of the form draft until the administrator clicks **Guardar ajustes**.

### 4. Client-Side Inline Validation (Parity With Server)

Mirror the exact rules from [settings.put.ts](file:///c:/Users/tmdev/dev/yunis-dashboard-app/server/api/admin/settings.put.ts) using pure `computed` validation state (no side effects):

1. `closesMin <= opensMin` → `"La hora de cierre debe ser posterior a la de apertura."`
2. `closesMin >= 24 * 60` → `"La hora de cierre debe ser antes de medianoche."`
3. Overlapping intervals on the same day (`a.opensMin < b.closesMin && b.opensMin < a.closesMin`) → `"Los horarios de un mismo día no pueden traslaparse."`

Presentation:
- Highlight invalid inputs with `input-error` and `aria-invalid="true"`.
- Render concise error text beneath the offending interval or day (`text-sm text-error`) linked via `aria-describedby`.
- Note on HTML `input[type="time"]` empty/cleared state: guard `toMin()` so clearing a field does not silently coerce to `00:00` without signaling an invalid/empty time.
- In [SalonSettingsForm.vue](file:///c:/Users/tmdev/dev/yunis-dashboard-app/app/components/settings/SalonSettingsForm.vue), optionally emit/expose validity or disable/block submit while client-side hours errors exist, focusing/announcing the error so the user gets immediate feedback before hitting the API.

### 5. Vue & Styling Conventions

- Follow `vue-best-practices`:
  - Composition API `<script setup lang="ts">`, `defineModel<BusinessHoursDto[]>({ required: true })`.
  - Keep pure helper functions (`toTime`, `toMin`, `validateHours`) pure and typed; use `shallowRef` for primitives and pure `computed` derivations.
  - Keep templates declarative; avoid `v-if` + `v-for` on the same element.
  - Keep `<script>` → `<template>` → `<style>` order (using scoped classes only if needed beyond Tailwind v4 + daisyUI 5 utilities).
- Follow `globals.css` accessibility rules:
  - Rely on semantic theme tokens (`yunis` light / `yunis-dark` dark).
  - Preserve visible `:focus-visible` outlines and WCAG AA contrast for buttons, inline `.label` spans, and status/error text.

## Risks & Trade-offs

- **Native time-input width varies slightly across browsers/OS locales**: Mitigated by generous minimum width (`min-w-[11.5rem]`, `sm:w-48`), `flex-wrap` fallback, and automated Playwright bounding-box overlap assertions.
- **Draft-only copy action**: Copying overwrites target days in the form immediately without confirmation modal; mitigated by clear status feedback and the fact that nothing persists until clicking **Guardar ajustes**.
- **Existing tests**: Ensure existing `aria-label` strings (`${day.label}: hora de apertura`, `${day.label}: hora de cierre`, `Quitar intervalo del ${day.label}`) remain intuitive and accessible.
