# Mini-Spec 05 — Budget and Monthly Planning

## 1. Purpose

Help users establish spending limits and plan the next month according to their personal financial goals.

## 2. User Stories

- As a user, I want to set an overall monthly spending budget.
- As a user, I want to set limits for individual categories.
- As a user, I want suggestions that help me save more or control spending.
- As a user, I want to understand and edit a proposed plan before accepting it.

## 3. Goal Options

- Save a target amount.
- Reduce spending in selected categories.
- Stay within a total monthly budget.
- Allocate available money across categories.
- Review spending without setting a specific savings target.

## 4. Functional Requirements

- Users can create, edit, and deactivate a monthly budget.
- A budget may contain an overall limit, category limits, and a savings target.
- The system proposes next-month allocations using recent spending history and the user's selected goals.
- Each proposal explains its assumptions, historical baseline, and difference from recent spending.
- Users can edit, accept, or reject proposed allocations.
- The app tracks actual spending against confirmed limits.
- The interface distinguishes historical facts from future estimates.
- If insufficient historical data exists, the system explains the limitation and allows the user to define a starting budget manually.
- Budgets are stored on the shared backend. A budget created or edited on Android is visible on the web, and vice versa.
- If the same budget is edited concurrently on both clients, the backend shall detect the conflict (for example, using a version field) rather than silently overwriting changes.

## 5. Planning Logic

Use deterministic calculations for totals and budget constraints.

AI may explain spending patterns and suggest options, but every proposed allocation must be validated by backend rules.

The planner must not allocate more money than the user has explicitly declared available.

The planner must not assume that all future income is guaranteed.

An estimated remaining amount must not be presented as a verified bank balance.

## 6. Acceptance Criteria

- Users can create, update, and view budgets for a selected month.
- The system flags plans whose allocations exceed the declared available amount.
- Suggestions explain their assumptions and can be edited or rejected.
- Actual spending updates budget progress.
- Insufficient data is handled without fabricating historical information.
- The application does not provide investment, tax, or credit advice within this feature.

## 7. Open Decisions

- Will the plan be based on net income, user-entered available funds, or another explicitly selected value?
- How will irregular income and one-time expenses be handled?
- Should the app notify users when they approach or exceed a budget limit (for example, Android push notifications, in-app alerts on both clients, or email)?
- Should unused budget amounts roll over to the following month?