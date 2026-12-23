# Spec Delta

## ADDED Requirements

### Requirement: Email and password authentication
The system SHALL offer email and password as the primary method for registering and signing in. It SHALL validate email format and require a non-empty password that meets minimum length rules on sign-up, reject invalid credentials or duplicate sign-up emails without creating a session, and avoid revealing whether an account exists on sign-in failures.

#### Scenario: Register with email and password
- **WHEN** a new visitor submits a valid email, a password meeting minimum length requirements, and an optional name in sign-up mode
- **THEN** the system creates a client account and establishes a secure session (or guides the user to sign in if provider configuration requires verification)

#### Scenario: Sign in with valid credentials
- **WHEN** a registered user submits their email and matching password
- **THEN** the system establishes a secure session and navigates to their destination

#### Scenario: Reject invalid credentials
- **WHEN** a user submits an unregistered email or wrong password
- **THEN** authentication is rejected with a generic error message without creating a session

#### Scenario: Reject weak or invalid sign-up input
- **WHEN** a user submits an invalid email address or a password shorter than the minimum length during sign-up
- **THEN** the system rejects the submission with a Spanish validation message without creating an account

## MODIFIED Requirements

### Requirement: Email OTP authentication
The system SHALL keep email OTP authentication available as a secondary method alongside email and password. Users SHALL be able to register and sign in using an email address and a time-limited, single-use one-time code delivered by email. It SHALL reject expired, invalid, reused, and rate-limited codes without creating a session; delivery failures SHALL be reported without revealing whether an account exists. SMS is not supported in this MVP.

#### Scenario: Verify a code
- **WHEN** a user selects the secondary email-code option and enters a valid, unexpired code sent to their email
- **THEN** the system creates or signs in to their account and establishes a secure session

#### Scenario: Reuse a code
- **WHEN** a previously used code is submitted again
- **THEN** authentication is rejected

### Requirement: Preserve administrator access
Once the first administrator exists, the system SHALL atomically reject any role change that would leave no administrator, including concurrent role changes. The system SHALL provide a documented server-side recovery command restricted to deployment operators that grants the administrator role to an existing verified account without requiring an active administrator session.

#### Scenario: Concurrent administrator demotions
- **WHEN** two concurrent role changes would each demote a different one of the only two administrators
- **THEN** at most one demotion succeeds and at least one administrator remains

#### Scenario: Recover access without an administrator session
- **WHEN** a deployment operator runs the recovery command for an existing verified account
- **THEN** the account can sign in using email and password or email OTP and exercise administrator permissions
