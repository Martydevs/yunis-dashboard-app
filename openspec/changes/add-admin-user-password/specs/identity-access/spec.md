# Spec Delta

## ADDED Requirements

### Requirement: Administrator password assignment
The system SHALL allow administrators to assign or replace a password for an existing user account from `/panel/usuarios`, while rejecting anonymous (`401`) and non-administrator (`403`) requests. Passwords MUST be validated on client and server (`8`–`128` characters) with Spanish errors, MUST NOT be logged, cached, returned, or stored in `public` tables, and once set SHALL enable email-and-password sign-in on `/entrar` alongside email OTP.

#### Scenario: Administrator assigns a password to an existing user
- **WHEN** an administrator with Neon Auth admin privileges submits a valid password (`8` to `128` characters) and matching confirmation for an existing user on `/panel/usuarios`
- **THEN** the server delegates password hashing and storage to the authentication provider, returns a non-cached (`Cache-Control: no-store`) success response without echoing the password, clears the dialog inputs, displays a Spanish confirmation status, and the user can sign in on `/entrar` with email and password while email OTP remains available

#### Scenario: Unauthorized request is rejected
- **WHEN** an anonymous visitor, client, or accountant submits a request to assign a user's password
- **THEN** the server rejects the request (`401` for anonymous, `403` for non-administrator roles) without modifying credentials or exposing user data

#### Scenario: Invalid password is rejected
- **WHEN** a password shorter than 8 characters, longer than 128 characters, or not matching the confirmation is submitted
- **THEN** the client or server rejects the submission with a Spanish validation error without changing credentials

#### Scenario: Unknown user or missing provider admin permission
- **WHEN** an administrator submits a valid password for a non-existent user ID or lacks the required provider-level admin permission
- **THEN** the server rejects the request with a clean Spanish error (`404` for an unknown user, `403` for missing provider admin permission) without logging or echoing the password
