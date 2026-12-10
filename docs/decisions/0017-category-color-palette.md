# ADR-0017 — Category Color Palette

- **Status:** Accepted
- **Accepted-by:** owners (both partners), 2026-12-10, relayed by ceo: "1. Palette: option a. The cto writes ADR-0017 with: ten color names (red, orange, amber, green, teal, blue, indigo, purple, pink, grey), each with fixed Material 3 light and dark values in one Android file; the contract accepts only these names. Each of the 16 system categories gets a fixed color from this palette; a custom category with no color shows grey. We accept ADR-0017 with this content: set it to Accepted, quoting these words."; 2026-12-10, relayed by ceo: "1) Confirm the system-category color table as written."
- **Date:** 2026-12-10
- **Resolves:** gap in ADR-0010 ("`color` (optional, from a fixed palette)" — the palette was never listed). **Amends** ADR-0010 on that point only; ADR-0010 itself stays unchanged.

## Context
ADR-0010 gives custom categories an optional `color` "from a fixed palette", and Mini-Spec 08 lets users change a category's colour, but no document lists the palette. Without a list, the contract (S1-05) cannot validate `color`, the server (S1-09) cannot reject bad values, and the Android categories screen (S1-18) cannot show a picker. System categories (ADR-0008) have no color at all, so the dashboard chart and category lists would have nothing to draw them with.

## Decision

### Palette
- The palette is exactly ten color **names**: `red`, `orange`, `amber`, `green`, `teal`, `blue`, `indigo`, `purple`, `pink`, `grey`.
- The API carries only the name, never a hex value. Colors are rendered by the clients.

### Contract (S1-05)
- `api/openapi.yaml` defines the color as a **string enum** with exactly these ten values (one shared schema, e.g. `CategoryColor`), used by the category create, update and response schemas.
- `color` stays optional on custom categories (ADR-0010). Any other value is invalid.

### Server (S1-09)
- `POST` and `PATCH /api/v1/categories` reject a `color` outside the enum with HTTP 400 `VALIDATION_FAILED` (ADR-0012).
- `GET /api/v1/categories` returns each system category with its fixed `color` from the table below. A custom category returns `color` only when the user set one.

### Android (S1-18, and every screen that draws a category)
- **One** Android resource file holds a light and a dark value for each of the ten names. All screens (categories screen, color picker, transactions list, dashboard chart and list) take colors from this file only.
- The exact Material 3 light and dark values are **chosen in S1-18 from the Material 3 baseline palette** and reviewed in that PR. This ADR does not fix hex codes.
- When `color` is absent, the category is drawn in **grey**.
- Every swatch in the color picker has a localized content description (TalkBack label) with the color name in the active language (backlog rule for every Android card, ADR-0016 §Consequences).
- Color is never the only cue: the category name is always shown next to its color (Mini-Spec 04).

### System category colors
**Assignment proposed by cto and confirmed by the owners on 2026-12-10:** "1) Confirm the system-category color table as written." The table below is binding as written.

| System category key (ADR-0008) | Color |
|---|---|
| `housing_utilities` | indigo |
| `groceries` | green |
| `restaurants` | orange |
| `shopping` | pink |
| `transportation` | blue |
| `health` | red |
| `education` | purple |
| `insurance` | indigo |
| `entertainment` | amber |
| `travel` | teal |
| `income` | green |
| `transfers` | grey |
| `fees` | red |
| `savings` | purple |
| `other` | grey |
| `uncategorized` | grey |

Ten colors cannot cover 16 categories without repeats. The table repeats colors only between categories that are related or rarely shown side by side: `income` is on the income side and never in the spending chart (ADR-0016); `transfers` is shown as its own line, outside the totals; `other` and `uncategorized` are neutral fallbacks.

## Alternatives considered
- Free hex colors (`#RRGGBB`) from the client — rejected: no dark-mode pairing, hard to keep accessible, and each client would need its own validation.
- A larger palette (for example 16 or more names, one per system category) — not chosen: the owners chose the ten-name palette (option a); more names make the picker harder to use and to label.
- Colors only on custom categories, none on system categories — not chosen: the owners decided that each system category gets a fixed color, and the dashboard chart needs a color for every category.
- Hex values fixed in this ADR — not chosen: the values belong in the Android resource file and are picked from the Material 3 baseline palette in S1-18, where they can be checked in light and dark themes.

## Consequences
- S1-05 adds the `CategoryColor` enum and uses it in the category schemas; S1-06 generates it into the Kotlin models.
- S1-09 validates `color` against the enum and returns the fixed color for system categories; tests cover a valid color, an invalid color (400 `VALIDATION_FAILED`), an absent color, and the color of each system category.
- S1-18 adds the single Android color resource file (light and dark values per name), the picker with localized TalkBack labels on each swatch, and the grey default. S1-20 and S1-21 use the same file.
- Adding or removing a color name later needs a new ADR and a contract change.
