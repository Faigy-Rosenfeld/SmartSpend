# Mini-Spec 06 — Anomaly Detection and Alerts

## 1. Purpose

Identify transactions and spending patterns that differ from a user's normal activity without automatically claiming that an anomaly is fraudulent.

## 2. Alert Types

- Possible duplicate transaction.
- Unusual increase in a recurring bill, such as a mobile phone or insurance payment.
- Sudden increase in spending within a category.
- Unusually large single transaction compared with the user's history.

## 3. Functional Requirements

- Duplicate detection uses stable transaction identifiers when available.
- When stable identifiers are unavailable, duplicate candidates are identified using conservative matching based on date, amount, merchant or description, and available account context.
- Category anomaly detection compares recent spending with an appropriate historical baseline.
- Recurring-bill detection groups likely recurring merchants and compares the latest amount with previous charges.
- Each alert includes its type, explanation, related transaction or category, detection date, and status.
- Users can mark an alert as expected, dismiss it, or inspect the related transactions.
- Alerts must not be presented as proof of fraud.
- The system avoids repeatedly notifying users about the same unresolved event.
- Alerts and their statuses are stored on the backend and shared between clients. An alert dismissed on Android is shown as dismissed on the web, and vice versa.

## 4. Detection Principles

Use deterministic matching rules and transparent statistical methods for detection.

AI may explain why an alert was generated, but the underlying evidence must be calculated from transaction data.

Do not classify a payment as a duplicate solely because the merchant and amount match. Legitimate recurring purchases can have identical values.

If insufficient historical data exists, the system must explain that a reliable personal baseline is unavailable.

## 5. Acceptance Criteria

- Test datasets produce expected duplicate candidates and unusual-spending alerts.
- Users can dismiss false positives or mark activity as expected.
- Alerts are isolated by user.
- The interface communicates uncertainty and displays supporting evidence.
- The system distinguishes a potential anomaly from a confirmed duplicate.

## 6. Open Decisions

- How much transaction history is required before personal baselines are used?
- Which thresholds should initially trigger alerts?
- Should users be able to adjust detection sensitivity?
- Will alerts be displayed only inside the clients, or will Android push notifications (for example, Firebase Cloud Messaging) also be supported? Browser notifications are not planned for the initial release.
- How should recurring payments with variable amounts be handled?