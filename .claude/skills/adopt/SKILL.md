---
name: adopt
description: Adopt an existing project into the agent workflow. pm and cto read existing specs, ADRs, contract and board, and write an adoption report without changing any existing document. Run by the ceo in the main session.
disable-model-invocation: true
---

# /adopt

Run as the ceo. Read **Project Config** in `CLAUDE.md`. No existing document, card or code file may be changed in this flow.

1. Delegate in parallel:
   - `pm` (adopt mode): read every spec and every card on the board. Report: specs without a status line (`Status: X` or `- **Status:** X`, Ground Rule 2), gaps, contradictions between specs, ambiguities, cards without acceptance criteria, cards with no spec link.
   - `cto` (adopt mode): read every ADR, the API contract and the code layout. Report: missing ADRs for decisions visible in the code, contradictions between ADRs, contract vs. spec gaps, cards that break the Card Template.
2. Delegate to `pm` to merge both REPORTs into `docs/reports/adoption-report.md` (the reports directory from Project Config) with sections:
   `Summary`, `Gaps`, `Contradictions`, `Ambiguities`, `Missing ADRs`, `Cards Without Acceptance Criteria`, `Recommended Next Steps`, `Questions for Owner`.
   Each finding cites its source (file path or card ID).
3. **Gate** — show the owner the report path, the counts per section and the questions. Stop.
