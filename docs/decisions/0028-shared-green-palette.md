# ADR-0028 — Shared Green Palette for Web and Android

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-22, relayed by ceo: "I accept ADR-0028" (Faigy Rosenfeld, comment on PR #82, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/82#issuecomment-7943501161); "I accept ADR-0028" (Odelia Nakache, comment on PR #82, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/82#issuecomment-7943511018)
- **Date:** 2026-12-22
- **Resolves:** Owner request 2026-12-22 (faigyrosenfeld: shared green palette for the approved look, text must meet WCAG AA) and the owner decisions of 2026-12-22 on the first draft (system light/dark on Android, main-card gradients, derived values, chart columns, dashboard mapping). Replaces the "Material 3 baseline colors / `lightColorScheme()` defaults" rule of S1-40 (`docs/plan/slice-1-backlog.md`) and of Android `ui/theme/Theme.kt`. ADR-0011, ADR-0017 and ADR-0027 are not changed.

## Context
The owners approved a new look: the web is light (background #F7F8F7, white cards, dark green primary, a flat dark green main-total card with subtle shapes), Android has a light and a dark scheme, and the dark scheme has a dark green gradient on the main-total card. Today both clients use the Material 3 baseline purple scheme: `web/src/global.css` copies the `lightColorScheme()` defaults (S1-40 wording "matching Android's Theme.kt lightColorScheme defaults"), `web/test/styles.test.ts` pins those hex values, and Android `Theme.kt` calls `lightColorScheme()` / `darkColorScheme()` with no arguments and follows the phone's light/dark setting. The owner gave five values: primary #1B4D3E, light green #B9F2A1, mint #2DD4A7, web background #F7F8F7, app dark background #030D0A. Two of them fail as text on light backgrounds (see the contrast table), so the decision must say where each value may be used.

Owner decisions on the first draft (faigyrosenfeld, 2026-12-22): Android follows the phone's light/dark setting with both schemes; the web main card is flat #1B4D3E with subtle shapes; the Android dark main card is a gradient from #0C3428 to #1C6F58 (not #1B4D3E to #030D0A); the derived (d) values are accepted as long as every text pair passes WCAG AA; the highest chart column is #1B4D3E, the others #3B806B, and light green is only the track behind the bars.

Dashboard mapping (pm recommendation, accepted by the owner; no new figures): the expenses total is the main-total card; the existing income and net cash flow totals are the white cards beside it. No trend, balance or other new figure is added.

## Decision

### 1. Roles
Values marked **(d)** are a *derivation* by the cto from the owner's values; the owner accepted them on the condition that every text pair passes WCAG AA (contrast table below).

| Role (CSS token / Compose `ColorScheme` field) | Light: web and Android light scheme | Android dark scheme |
|---|---|---|
| primary | #1B4D3E | #B9F2A1 |
| on-primary | #FFFFFF | #1B4D3E |
| primary-container | #B9F2A1 | #1B4D3E |
| on-primary-container | #1B4D3E | #B9F2A1 |
| secondary (text-safe green) | #0F6E55 (d) | #2DD4A7 |
| on-secondary | #FFFFFF | #030D0A |
| accent fill, web only: `--accent` (mint, non-text) | #2DD4A7 | — |
| background | #F7F8F7 | #030D0A (flat) |
| on-background | #14201B (d) | #E1EBE5 (d) |
| surface | #F7F8F7 | #030D0A |
| on-surface | #14201B (d) | #E1EBE5 (d) |
| surface-container-lowest (cards) | #FFFFFF | — |
| surface-container-low / dark `surfaceContainer` (cards) | #EEF2EF (d) | #13261F (d) |
| dark `surfaceContainerLow` | — | #0B1A15 (d) |
| surface-variant | #DDE5E0 (d) | #2E3D37 (d) |
| on-surface-variant | #43514A (d) | #B7C7BF (d) |
| outline (input borders, 3:1) | #6F7C75 (d) | #8FA39A (d) |
| outline-variant (dividers, decorative) | #C3CEC7 (d) | #2E3D37 (d) |
| error / on-error | #B3261E / #FFFFFF (unchanged) | #F2B8B5 / #601410 (Material 3 dark default, unchanged) |
| chart-bar-1 (highest column) | #1B4D3E | #2DD4A7 (d) |
| chart-bar-2 (all other columns, pill-bar fills) | #3B806B | #22A884 (d) |
| chart-track (track behind columns and pill bars) | #B9F2A1 | #2E3D37 (d) |
| chart value label | on-surface #14201B | on-surface #E1EBE5 |

- Web stays **light only**: no `prefers-color-scheme` rule (current S1-40 rule, kept).
- Android follows the phone's light/dark setting with both schemes defined; dynamic (wallpaper) color stays off. The demo is run with the phone in dark mode.
- The Android dark screen background is flat #030D0A. There is no screen-background gradient; #1B4D3E to #030D0A is not used.

### 2. Main-total card
| Role | Web (light) | Android light scheme | Android dark scheme |
|---|---|---|---|
| main-card background | #1B4D3E, flat | #1B4D3E, flat (d, same as web) | vertical gradient #0C3428 (start) to #1C6F58 (end) |
| main-card-shape (decorative geometric shapes) | #2D5B4D (d): #1B4D3E mixed with 8% white, solid, decorative only | #2D5B4D (d) | none required |
| amount and main text | #FFFFFF | #FFFFFF | #FFFFFF |
| label / secondary text | #B9F2A1 | #B9F2A1 | #D8E1DC (d) on-main-card-variant |
| accent text (if any) | not used (mint fails on the shapes) | not used | #A5EDD9 (d) on-main-card-accent |

- The shapes are a solid fill (not stacked transparency), so the lightest color text can sit on is #2D5B4D; overlapping shapes do not create a lighter color.
- On the Android dark card the gradient brightens monotonically from start to end, so the end #1C6F58 is the worst case; every pair is also checked at the sRGB mid-point #145240.
- On the dark card, on-surface-variant #B7C7BF and mint #2DD4A7 are **not** used as text (they fail at the gradient end); the card uses #D8E1DC and #A5EDD9, the nearest lighter values of the same hues that pass 4.5:1 at every point.

### 3. Usage rules (WCAG AA)
- Text needs 4.5:1, large text (24px, or 18.66px bold) 3:1, UI component borders and meaningful graphics 3:1. Every text pair used by this ADR passes 4.5:1; the failing rows in the table are listed only to justify the rules below.
- **Mint #2DD4A7 and light green #B9F2A1 are never text, icons or chart bars on light surfaces** (1.2–1.9:1). On light, mint is a fill only (containers, `--accent`), and light green is a container fill (primary-container) and the chart track behind columns and pill bars. Text on them is #1B4D3E or on-surface #14201B.
- On the dark scheme and on #1B4D3E, mint and light green may be text and graphics, except on the Android dark main card (section 2).
- Web charts: the highest column uses chart-bar-1 #1B4D3E (equal to `--primary`, so S1-40 AC-5 "the chart color comes from the primary variable" still holds for the highest column), all other columns and the pill-bar fills use chart-bar-2 #3B806B, and the track behind them is chart-track #B9F2A1. Each column carries its value as text, so the two bar colors do not need 3:1 against each other (2.06:1).
- Android dark chart colors (cto proposal, accepted with this ADR by both owners, including odelianakache, Android owner, on 2026-12-22): chart-bar-1 mint #2DD4A7, chart-bar-2 #22A884 (d), chart-track #2E3D37 (d). Light green is not used as a bar here, to follow the owner's rule that light green is only the track. Android light scheme charts use the light column.
- Category colors (ADR-0017) are not changed here: the ten names and the system-category table stay as written; S1-18 still picks their hex values and must check them against the surfaces above.

### 4. What changes once Accepted (no color code in this change)
- `web/src/global.css`: the color tokens in `:root` take the light column; `--secondary` changes; `--accent`, `--chart-bar-1`, `--chart-bar-2`, `--chart-track`, `--main-card` and `--main-card-shape` are added; the header comment no longer says "lightColorScheme() defaults".
- `web/test/styles.test.ts`: `BASELINE` (and the AC-1 test name) pins the new light values instead of the Material 3 baseline; AC-2 (no `prefers-color-scheme`) stays.
- `android/.../ui/theme/Theme.kt`: `lightColorScheme(...)` and `darkColorScheme(...)` get the two columns; the main-card colors and the dark gradient are app constants next to the scheme (they are not `ColorScheme` fields); the "standard Material 3 colors" comment changes.
- `docs/plan/slice-1-backlog.md`: the S1-40 wording "Material 3 baseline light colors, matching Android's `ui/theme/Theme.kt` (`lightColorScheme` defaults)" is read as "the ADR-0028 light colors, matching Theme.kt"; the text is updated in the first web card that applies this ADR.

### 5. Order
Accepted by both owners → this docs PR merged → one card per platform applies it: web (owner faigyrosenfeld), Android (owner odelianakache). Until then both clients keep the current tokens, and the web card in progress keeps using the token names so only the values change later.

## Consequences
- One palette, one role table; each client maps roles to its own token names.
- Text contrast is guaranteed by the table; designers must not place mint or light green text on light surfaces, and must not use #B7C7BF or mint as text on the Android dark main card.
- The dashboard keeps its existing figures: expenses as the main card, income and net cash flow as white cards.
- `styles.test.ts` stops matching Android's library defaults and starts matching this ADR; the two client cards must keep the light values identical.
- Changing a value later needs a new ADR (or an amendment) with a new contrast check.

## Alternatives considered
- **Keep the Material 3 baseline purple** — rejected: does not match the approved look.
- **Use mint as the web primary** — rejected: 1.89:1 on white, fails for text, buttons and bars.
- **Generate the scheme from #1B4D3E with the Material theme builder** — not chosen: the derived tones would not equal the owner's given values; the table keeps the five given values exactly.
- **Android dark only** — rejected by the owner: Android follows the phone's light/dark setting; the demo uses dark mode.
- **Dark screen-background gradient #1B4D3E to #030D0A** — rejected by the owner; the gradient is on the dark main card only (#0C3428 to #1C6F58).
- **Light green as a chart column** — rejected by the owner (1.29:1 on white); light green is the track only.

## Contrast check (computed with a Node script, WCAG 2.x relative luminance)

### Light (web and Android light scheme)
| Foreground | Background | Ratio | Use | Result |
|---|---|---|---|---|
| #2DD4A7 mint | #FFFFFF | 1.89 | text | **fails** (fill only) |
| #2DD4A7 mint | #F7F8F7 | 1.78 | text | **fails** (fill only) |
| #B9F2A1 light green | #FFFFFF | 1.29 | text | **fails** (fill / track only) |
| #B9F2A1 light green | #F7F8F7 | 1.21 | text | **fails** (fill / track only) |
| #1B4D3E primary | #FFFFFF | 9.64 | text | pass |
| #1B4D3E primary | #F7F8F7 | 9.06 | text | pass |
| #1B4D3E primary | #EEF2EF | 8.53 | text | pass |
| #1B4D3E primary | #DDE5E0 | 7.51 | text | pass |
| #FFFFFF on-primary | #1B4D3E | 9.64 | text | pass |
| #1B4D3E on-primary-container | #B9F2A1 | 7.47 | text | pass |
| #1B4D3E | #2DD4A7 mint fill | 5.09 | text | pass |
| #0F6E55 secondary (d) | #FFFFFF | 6.21 | text | pass |
| #0F6E55 secondary (d) | #F7F8F7 | 5.83 | text | pass |
| #0F6E55 secondary (d) | #EEF2EF | 5.49 | text | pass |
| #0F6E55 secondary (d) | #DDE5E0 | 4.84 | text | pass |
| #FFFFFF on-secondary | #0F6E55 | 6.21 | text | pass |
| #14201B on-surface (d) | #F7F8F7 | 15.75 | text | pass |
| #14201B on-surface (d) | #FFFFFF | 16.77 | text | pass |
| #14201B on-surface (d) | #EEF2EF | 14.84 | text | pass |
| #14201B on-surface (d) | #DDE5E0 | 13.06 | text | pass |
| #43514A on-surface-variant (d) | #FFFFFF | 8.35 | text | pass |
| #43514A on-surface-variant (d) | #F7F8F7 | 7.84 | text | pass |
| #43514A on-surface-variant (d) | #EEF2EF | 7.39 | text | pass |
| #43514A on-surface-variant (d) | #DDE5E0 | 6.51 | text | pass |
| #6F7C75 outline (d) | #FFFFFF | 4.36 | border 3:1 | pass |
| #6F7C75 outline (d) | #F7F8F7 | 4.10 | border 3:1 | pass |
| #6F7C75 outline (d) | #EEF2EF | 3.86 | border 3:1 | pass |
| #C3CEC7 outline-variant (d) | #FFFFFF | 1.62 | decorative only | n/a |
| #B3261E error | #FFFFFF | 6.54 | text | pass |
| #B3261E error | #F7F8F7 | 6.14 | text | pass |
| #B3261E error | #EEF2EF | 5.78 | text | pass |
| #FFFFFF on-error | #B3261E | 6.54 | text | pass |

### Light main-total card (web, Android light)
| Foreground | Background | Ratio | Use | Result |
|---|---|---|---|---|
| #FFFFFF amount / main text | #1B4D3E main card | 9.64 | text | pass |
| #FFFFFF amount / main text | #2D5B4D main-card-shape (d) | 7.73 | text | pass |
| #B9F2A1 label | #1B4D3E main card | 7.47 | text | pass |
| #B9F2A1 label | #2D5B4D main-card-shape (d) | 6.00 | text | pass |
| #2DD4A7 mint | #2D5B4D main-card-shape (d) | 4.08 | text | **fails** (not text on this card) |
| #2D5B4D main-card-shape (d) | #1B4D3E main card | 1.25 | decorative only | n/a |

### Light charts
| Foreground | Background | Ratio | Use | Result |
|---|---|---|---|---|
| #1B4D3E chart-bar-1 | #FFFFFF | 9.64 | graphic 3:1 | pass |
| #1B4D3E chart-bar-1 | #F7F8F7 | 9.06 | graphic 3:1 | pass |
| #1B4D3E chart-bar-1 | #B9F2A1 chart-track | 7.47 | graphic 3:1 | pass |
| #3B806B chart-bar-2 | #FFFFFF | 4.68 | graphic 3:1 | pass |
| #3B806B chart-bar-2 | #F7F8F7 | 4.40 | graphic 3:1 | pass |
| #3B806B chart-bar-2 | #B9F2A1 chart-track | 3.63 | graphic 3:1 | pass |
| #B9F2A1 chart-track | #FFFFFF | 1.29 | decorative only | n/a |
| #14201B value label (on-surface) | #FFFFFF | 16.77 | text | pass |
| #14201B value label (on-surface) | #B9F2A1 chart-track | 13.00 | text | pass |
| #43514A category label (on-surface-variant) | #FFFFFF | 8.35 | text | pass |

### Android dark scheme
| Foreground | Background | Ratio | Use | Result |
|---|---|---|---|---|
| #E1EBE5 on-surface dark (d) | #030D0A | 16.15 | text | pass |
| #E1EBE5 on-surface dark (d) | #0B1A15 | 14.68 | text | pass |
| #E1EBE5 on-surface dark (d) | #13261F | 13.00 | text | pass |
| #B7C7BF on-surface-variant dark (d) | #030D0A | 11.20 | text | pass |
| #B7C7BF on-surface-variant dark (d) | #0B1A15 | 10.18 | text | pass |
| #B7C7BF on-surface-variant dark (d) | #13261F | 9.01 | text | pass |
| #B9F2A1 primary dark | #030D0A | 15.27 | text | pass |
| #B9F2A1 primary dark | #13261F | 12.29 | text | pass |
| #B9F2A1 on-primary-container dark | #1B4D3E primary-container dark | 7.47 | text | pass |
| #1B4D3E on-primary dark | #B9F2A1 | 7.47 | text | pass |
| #2DD4A7 secondary dark | #030D0A | 10.40 | text | pass |
| #2DD4A7 secondary dark | #13261F | 8.37 | text | pass |
| #030D0A on-secondary dark | #2DD4A7 | 10.40 | text | pass |
| #8FA39A outline dark (d) | #030D0A | 7.39 | border 3:1 | pass |
| #8FA39A outline dark (d) | #13261F | 5.94 | border 3:1 | pass |
| #F2B8B5 error dark | #030D0A | 11.54 | text | pass |
| #F2B8B5 error dark | #13261F | 9.28 | text | pass |
| #601410 on-error dark | #F2B8B5 | 7.66 | text | pass |

### Android dark main-total card (gradient #0C3428 → #1C6F58, mid-point #145240)
| Foreground | Background | Ratio | Use | Result |
|---|---|---|---|---|
| #FFFFFF amount | #0C3428 start | 13.66 | text | pass |
| #FFFFFF amount | #145240 mid | 9.09 | text | pass |
| #FFFFFF amount | #1C6F58 end | 6.06 | text | pass |
| #E1EBE5 on-surface dark (d) | #0C3428 start | 11.20 | text | pass |
| #E1EBE5 on-surface dark (d) | #145240 mid | 7.45 | text | pass |
| #E1EBE5 on-surface dark (d) | #1C6F58 end | 4.97 | text | pass |
| #B9F2A1 primary dark | #0C3428 start | 10.59 | text | pass |
| #B9F2A1 primary dark | #145240 mid | 7.04 | text | pass |
| #B9F2A1 primary dark | #1C6F58 end | 4.70 | text | pass |
| #D8E1DC on-main-card-variant (d) | #0C3428 start | 10.23 | text | pass |
| #D8E1DC on-main-card-variant (d) | #145240 mid | 6.80 | text | pass |
| #D8E1DC on-main-card-variant (d) | #1C6F58 end | 4.54 | text | pass |
| #A5EDD9 on-main-card-accent (d) | #0C3428 start | 10.22 | text | pass |
| #A5EDD9 on-main-card-accent (d) | #145240 mid | 6.80 | text | pass |
| #A5EDD9 on-main-card-accent (d) | #1C6F58 end | 4.54 | text | pass |
| #B7C7BF on-surface-variant dark (d) | #1C6F58 end | 3.45 | text | **fails** (not used on this card; use #D8E1DC) |
| #2DD4A7 mint | #1C6F58 end | 3.20 | text | **fails** (not used on this card; use #A5EDD9) |

### Android dark charts (accepted with this ADR on 2026-12-22)
| Foreground | Background | Ratio | Use | Result |
|---|---|---|---|---|
| #2DD4A7 chart-bar-1 dark (d) | #030D0A | 10.40 | graphic 3:1 | pass |
| #2DD4A7 chart-bar-1 dark (d) | #13261F | 8.37 | graphic 3:1 | pass |
| #2DD4A7 chart-bar-1 dark (d) | #2E3D37 chart-track dark (d) | 6.03 | graphic 3:1 | pass |
| #22A884 chart-bar-2 dark (d) | #030D0A | 6.57 | graphic 3:1 | pass |
| #22A884 chart-bar-2 dark (d) | #13261F | 5.29 | graphic 3:1 | pass |
| #22A884 chart-bar-2 dark (d) | #2E3D37 chart-track dark (d) | 3.81 | graphic 3:1 | pass |
| #E1EBE5 value label dark | #13261F | 13.00 | text | pass |
