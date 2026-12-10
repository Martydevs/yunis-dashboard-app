# identity-access Specification

## Purpose

Provide verified client accounts and securely restrict operational data to authorized staff.

## Requirements

### Requirement: Email OTP authentication
The system SHALL allow users to register and sign in using an email address and a time-limited, single-use one-time code delivered by email. It SHALL reject expired, invalid, reused, and rate-limited codes without creating a session; delivery failures SHALL be reported without revealing whether an account exists. SMS is not supported in this MVP.

#### Scenario: Verify a code
- **WHEN** a user enters a valid, unexpired code sent to their email
- **THEN** the system creates or signs in to their account and establishes a secure session

#### Scenario: Reuse a code
- **WHEN** a previously used code is submitted again
- **THEN** authentication is rejected

### Requirement: Server-enforced roles
The system SHALL distinguish clients, administrators, and accountants and check current permissions on every protected server request. Administrators can manage roles and all business domains; accountants can manage sales only; clients can access only their own appointments. New public accounts SHALL be clients and cannot grant themselves staff access.

#### Scenario: Accountant requests appointment data
- **WHEN** an accountant requests a protected appointment or catalog-management endpoint
- **THEN** the server denies access without returning protected data

#### Scenario: Administrator changes a role
- **WHEN** an administrator updates a user's role
- **THEN** subsequent protected requests use the updated role

#### Scenario: Client attempts privilege escalation
- **WHEN** a client submits a role change for themselves
- **THEN** the server rejects it

### Requirement: Preserve administrator access
Once the first administrator exists, the system SHALL atomically reject any role change that would leave no administrator, including concurrent role changes. The system SHALL provide a documented server-side recovery command restricted to deployment operators that grants the administrator role to an existing verified account without requiring an active administrator session.

#### Scenario: Concurrent administrator demotions
- **WHEN** two concurrent role changes would each demote a different one of the only two administrators
- **THEN** at most one demotion succeeds and at least one administrator remains

#### Scenario: Recover access without an administrator session
- **WHEN** a deployment operator runs the recovery command for an existing verified account
- **THEN** the account can sign in through email OTP and exercise administrator permissions

### Requirement: Sign out
The system SHALL allow signed-in users to end their session.

#### Scenario: Sign out
- **WHEN** a user signs out
- **THEN** their session no longer authorizes protected requests
