# appointments Specification

## Purpose

Allow salon staff to schedule appointments and clients to request available times.

## Requirements

### Requirement: Calendar management
Administrators SHALL view appointments on a calendar and create, update, reschedule, confirm, and cancel appointments. Calendar times SHALL use the configured salon timezone and appointment history SHALL retain cancellation status.

#### Scenario: Reschedule appointment
- **WHEN** an administrator moves an appointment to an available time and saves
- **THEN** the calendar shows the updated time after reload

### Requirement: Client requests
Authenticated clients SHALL be able to request an appointment within configured business hours and availability, and view their own request and status. Requests start pending and require administrator confirmation. Unauthenticated visitors SHALL be prompted to sign in before submitting.

#### Scenario: Submit a request
- **WHEN** a signed-in client requests an available time
- **THEN** the system saves a pending request visible to that client and administrators

#### Scenario: Outside business hours
- **WHEN** a client requests a time outside the salon's configured availability
- **THEN** the request is rejected with an explanation

### Requirement: Revalidate staff scheduling operations
Confirmation, confirmed creation, and rescheduling SHALL validate the full interval against hours and closures current at commit. An unavailable interval SHALL be rejected with an explanation and no record changes.

#### Scenario: A closure is added after a request
- **WHEN** an administrator attempts to confirm a pending request whose interval overlaps a closure added after submission
- **THEN** the system explains that the interval is unavailable and the request remains pending

#### Scenario: Staff propose an unavailable interval
- **WHEN** an administrator creates a confirmed appointment or reschedules an appointment to an interval partly outside current business hours
- **THEN** the system rejects the operation without creating an appointment or changing an existing one

### Requirement: Preserve confirmed appointments when schedules change
Changes to business hours or closures SHALL NOT move or cancel existing confirmed appointments; staff may reschedule or cancel them explicitly.

#### Scenario: A closure affects an existing booking
- **WHEN** a newly configured closure overlaps an existing confirmed appointment
- **THEN** the existing appointment remains confirmed at its original time until staff explicitly change it

### Requirement: Prevent confirmed overlaps
The system SHALL prevent overlapping confirmed appointments for the salon even when requests are processed concurrently. Pending requests do not reserve time; a conflicting confirmation SHALL fail and preserve the pending request.

#### Scenario: Concurrent confirmations
- **WHEN** administrators attempt to confirm overlapping requests concurrently
- **THEN** at most one succeeds and the other receives a conflict message
