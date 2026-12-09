# Appointments

## Purpose

Allow salon staff to schedule appointments and clients to request available times.

## ADDED Requirements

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

### Requirement: Prevent confirmed overlaps
The system SHALL prevent overlapping confirmed appointments for the salon even when requests are processed concurrently. Pending requests do not reserve time; a conflicting confirmation SHALL fail and preserve the pending request.

#### Scenario: Concurrent confirmations
- **WHEN** administrators attempt to confirm overlapping requests concurrently
- **THEN** at most one succeeds and the other receives a conflict message
