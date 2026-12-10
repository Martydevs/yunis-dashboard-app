# app-experience Specification

## Purpose

Provide an accessible, responsive salon experience across public and staff interfaces.

## Requirements

### Requirement: Responsive branded interface
The application SHALL provide mobile-first layouts usable on phones, tablets and desktop, with a pink primary color, Montserrat sans-serif typography, and selectable light and dark themes using white and dark-grey base surfaces respectively. The chosen theme SHALL persist across visits.

#### Scenario: Switch theme
- **WHEN** a visitor selects the dark theme and reloads
- **THEN** the dark theme remains active

### Requirement: Accessible navigation and states
Navigation and interactive controls SHALL be keyboard operable, have accessible names and visible focus, and show loading, empty, validation and error states as applicable. Staff navigation SHALL expose only the actions permitted to the current role.

#### Scenario: Navigate on a phone
- **WHEN** a keyboard user opens and operates navigation at phone width
- **THEN** available destinations are reachable and focus remains visible
