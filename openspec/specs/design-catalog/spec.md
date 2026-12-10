# design-catalog Specification

## Purpose

Publish salon design images to a catalog that visitors can browse without an account.

## Requirements

### Requirement: Design management
Administrators SHALL be able to upload a design image, provide a title and description, edit the details, and publish or unpublish the design. Uploads SHALL reject unsupported image types and oversized files and SHALL report failures without presenting an unsaved design as saved.

#### Scenario: Publish a design
- **WHEN** an administrator publishes a saved design
- **THEN** it appears in the public catalog with its image and details

### Requirement: Revoke public access on unpublish
Once unpublishing succeeds, subsequent public requests SHALL NOT return the design or its image, including at previously issued image URLs. Public catalog and image responses SHALL NOT be reusable from browser or intermediary caches. This does not revoke bytes already downloaded.

#### Scenario: Unpublish a design
- **WHEN** an administrator unpublishes a design whose public image URL a visitor has already fetched
- **THEN** a fresh public catalog request omits the design and a request to that same image URL receives no image bytes

### Requirement: Public browsing
Visitors SHALL browse published designs without registering or signing in. Drafts SHALL be inaccessible to visitors, including through image URLs. The catalog SHALL offer a path to request an appointment and show useful empty and error states.

#### Scenario: Anonymous visitor views catalog
- **WHEN** an unauthenticated visitor opens the catalog
- **THEN** published designs are shown without exposing drafts
