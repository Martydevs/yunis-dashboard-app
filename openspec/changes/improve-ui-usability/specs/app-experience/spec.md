# Delta Specification: app-experience

## ADDED Requirements

### Requirement: Non-overlapping weekly business hours editor
The **Horario de atención** section on `/panel/ajustes` SHALL render weekly schedule controls using native time inputs (`type="time"`, 15-minute step) with sufficient responsive width that formatted 12-hour `es-MX` values, inline labels, and native picker indicators do not clip or overlap adjacent controls in light (`yunis`) or dark (`yunis-dark`) themes on mobile, tablet, or desktop viewports.

#### Scenario: Time inputs and remove button remain separated
- **WHEN** an administrator views `/panel/ajustes` at desktop or phone width in either light or dark theme
- **THEN** every opening and closing time input renders without clipping its value or picker indicator, and its bounding box does not overlap the adjacent remove button or cause horizontal overflow

### Requirement: Quick copy of a day's schedule to other days
The **Horario de atención** editor SHALL allow an administrator to copy a valid open day's intervals to other days in the draft schedule, including quick presets for weekdays (Monday–Friday) and all days as well as choosing specific target days.

#### Scenario: Copy Monday's schedule to weekdays
- **WHEN** an administrator configures one or more valid intervals on **Lunes** and triggers the quick-copy action targeting Monday–Friday
- **THEN** Tuesday through Friday receive identical copies of Monday's intervals in the form draft and an accessible status message confirms the copy without automatically saving to the server

#### Scenario: Copy disabled or blocked for invalid source day
- **WHEN** a day has no intervals or contains invalid/overlapping intervals
- **THEN** the quick-copy action is unavailable or prevents copying invalid intervals until the day's schedule is valid

### Requirement: Clear open/closed day state and toggle
Each weekday row in **Horario de atención** SHALL display an explicit open/closed state with an accessible toggle control. Toggling an open day off SHALL mark it as closed and preserve its intervals for the current editing session if toggled back on.

#### Scenario: Toggle a day closed and back open
- **WHEN** an administrator toggles an open weekday off and then toggles it back on before saving
- **THEN** the day displays `"Cerrado"` while off and restores its previous intervals when re-enabled

### Requirement: Client-side validation for business hours
The **Horario de atención** editor SHALL validate intervals before submission using the same rules enforced by the server: closing time must be after opening time, closing time must be before midnight, and intervals on the same day must not overlap. Validation errors SHALL be displayed inline in Spanish with accessible associations (`aria-invalid`, `aria-describedby`).

#### Scenario: Overlapping or inverted intervals show inline errors
- **WHEN** an administrator enters a closing time earlier than or equal to the opening time, or creates two overlapping intervals on the same day
- **THEN** the offending interval displays an inline Spanish validation message, marks the field invalid for assistive technologies, and blocks or clearly flags submission until corrected
