# Mini-Spec 08 — Profile, Preferences, and User Corrections

## 1. Purpose

Allow users to manage preferences and correct information used by SmartSpend.

## 2. Functional Requirements

- Users can view and update supported preferences, including currency, locale, and category preferences.
- Users can edit transaction descriptions or categories where permitted.
- Manual corrections are stored as the authoritative values for the affected transactions.
- User corrections may improve future merchant matching for the same user, subject to the approved privacy policy.
- Users can view import history and import processing statuses.
- Users can request account and data deletion.
- Destructive actions require confirmation and a clear explanation of their consequences.
- Preferences and corrections are stored on the backend and apply to both the Android and web clients.
- Single-transaction corrections are available on both clients. Bulk corrections and user-defined categorization rules are available on the web client only (Mini-Spec 11).
- Some preferences may be client-specific (for example, a theme setting). Such preferences must be clearly identified and may be stored locally on that client.

## 3. AI and Personalization

The application may use a user's corrections to improve future categorization suggestions.

Personalization must follow the documented data-processing policy.

Corrections must not silently overwrite unrelated transactions.

The system must distinguish user-confirmed categories from automatically generated suggestions.

## 4. Privacy Requirements

- Do not expose profile or transaction data to other users.
- Store only the Google profile information required by the application.
- Document the effect of account deletion on transactions, reports, backups, and third-party AI processing.
- Do not use personal financial records for AI model training without explicit product approval and an appropriate legal basis.

## 5. Acceptance Criteria

- Preference changes persist and are applied to relevant screens.
- Manual category corrections survive refresh and appear in analytics.
- Corrected transactions are not silently recategorized by later AI requests or by user-defined rules.
- A correction made on one client appears on the other client after refresh.
- Deletion requests are authenticated, confirmed, and processed according to the documented policy.

## 6. Open Decisions

- Which preferences will be available in the first release?
- ~~Can users create custom categories?~~ **Resolved: yes, in slice 1 — see ADR-0010.**
- Can users undo a manual correction?
- What is the exact account and data deletion workflow?