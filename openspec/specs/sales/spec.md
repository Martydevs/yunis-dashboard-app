# sales Specification

## Purpose

Keep an accurate manual record of salon sales for authorized staff.

## Requirements

### Requirement: Manual sale registration
Administrators and accountants SHALL be able to record a sale with a date, description, amount, currency, and optional client. The system SHALL validate the amount and persist it without floating-point rounding errors. No payment or banking transaction SHALL be initiated.

#### Scenario: Record a sale
- **WHEN** authorized staff submit a valid manual sale
- **THEN** the sale appears in sales history with its recorded amount and date

### Requirement: Sales history and corrections
Authorized staff SHALL be able to browse and filter sales by date, edit records, and void incorrect entries. Corrections and voids SHALL preserve an audit history identifying the actor and time; voided sales SHALL be distinguishable from active ones.

#### Scenario: Void a sale
- **WHEN** authorized staff void a recorded sale
- **THEN** history marks it void and retains the original record and actor

#### Scenario: Unauthorized sales access
- **WHEN** a client requests sales history
- **THEN** the server denies access
