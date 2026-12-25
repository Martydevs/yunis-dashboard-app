# Spec Delta

## ADDED Requirements

### Requirement: Self-service password reset via email OTP
The system SHALL provide a self-service password reset flow on `/entrar` using a time-limited, single-use 6-digit code sent via email (`type: 'forget-password'`). It SHALL enforce rate limiting on reset code requests, avoid revealing whether an account exists, validate the email, 6-digit code, and new password length (8–128 characters) on both client and server, and reject invalid, expired, reused, or rate-limited codes without updating any credentials or creating a session.

#### Scenario: Request a password reset code
- **WHEN** a visitor enters a valid email address in the password reset form and submits
- **THEN** the system applies the per-email OTP rate limit, requests a `forget-password` OTP through Neon Managed Better Auth, and displays a neutral Spanish confirmation message without revealing whether an account exists

#### Scenario: Complete password reset with a valid code
- **WHEN** a user submits their email, a valid unexpired 6-digit reset code, and a new password (8–128 characters) matching the confirmation field
- **THEN** the system updates the account password in Neon Managed Better Auth, clears sensitive form inputs, returns the user to sign-in mode with their email pre-filled, and displays a Spanish success notice

#### Scenario: Reject invalid, expired, or reused reset code
- **WHEN** a user submits an invalid, expired, or previously used 6-digit reset code
- **THEN** the system rejects the reset request with a safe Spanish error message without changing the password or creating a session

#### Scenario: Reject invalid reset input
- **WHEN** a user submits an invalid email, a non-6-digit code, a password outside 8–128 characters, or mismatched confirmation password
- **THEN** the system rejects the submission with a Spanish validation message without calling Neon Managed Better Auth or modifying any credential

#### Scenario: Rate-limit reset code requests
- **WHEN** more than the allowed number of OTP requests are made for the same email within the throttle window
- **THEN** the auth proxy rejects additional requests with HTTP `429` and a Spanish rate-limit message
