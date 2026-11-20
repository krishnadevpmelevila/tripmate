# TripMate Design System

The single source of truth is [`packages/ui/src/tokens.ts`](../packages/ui/src/tokens.ts):

- **Mobile** consumes the tokens through `apps/mobile/src/theme`.
- **Web apps** consume the generated CSS variables (`@tripmate/ui/tokens.css`), which are mapped into Tailwind in each app's `globals.css`.
- **High-fidelity screen designs:** [`design/screens.html`](design/screens.html) (open it in a browser).
- **Live component gallery:** mobile route `/dev/design-system`, available in development builds only.

## Principles

1. **Map first.** The route is the primary content. Chrome floats over the map; detail lives in bottom sheets.
2. **One primary action per screen.** It uses the dark-green primary button. Lime accent buttons are reserved for "go" moments in active-trip contexts (e.g. *I've arrived*, *Offer a ride*).
3. **Status in words.** Every state carries a text label; colour is never the only signal. A commute with two legs always shows two statuses.
4. **Honest UI.** No fake controls or dead links. Empty and error states explain what happened and offer a real next step.
5. **Quiet surfaces.** White and off-white surfaces, 1px borders, and modest radii (12px cards). There are no gradients, glows, glassmorphism or decorative motion.

## Colour

| Token | Light | Use |
|---|---|---|
| `primary` | `#20352A` | Primary buttons, selected chips, route line, tab highlight |
| `accent` | `#A7D94B` | Pickup pins, match-score rings, active-trip CTA (dark text on top) |
| `accentSubtle` / `accentText` | `#EEF7DB` / `#6E9A22` | Match reasons, "brand" status |
| `textPrimary` | `#17221D` | Body text |
| `textSecondary` | `#6B756F` | Supporting text (AA on white) |
| `surfaceMuted` | `#F6F7F5` | Secondary backgrounds, input fills |
| `border` | `#E7EBE7` | Card and divider lines |
| `success` | `#278451` | Confirmed, verified |
| `warning` / `warningText` | `#D99A32` / `#94600F` | Pending, needs attention (use `warningText` for text) |
| `danger` / `dangerText` | `#D94F4F` / `#B23B3B` | Cancellations, SOS, destructive actions |

There is a complete dark scheme, in which the primary role switches to lime. Contrast for text, button labels and status colours is unit-tested against WCAG AA (4.5:1) in both schemes (`packages/ui/src/tokens.test.ts`).

## Typography

Inter (400/500/600/700). On mobile it is bundled via `@expo-google-fonts/inter`; on the web it loads through `next/font`.

| Variant | Size / line | Weight | Use |
|---|---|---|---|
| display | 32/38 | 700 | Onboarding hero |
| title1 | 26/32 | 700 | Screen titles |
| title2 | 21/27 | 600 | Section titles |
| title3 | 18/24 | 600 | Card titles, times |
| body / bodyStrong | 16/23 | 400 / 600 | Default text |
| callout | 15/21 | 400 | Explanatory text |
| subhead | 14/20 | 500 | List titles, labels |
| footnote | 13/18 | 400 | Metadata |
| caption | 12/16 | 500 | Badges |
| overline | 11/14 | 600, uppercase | Section labels |

Dynamic type is respected, capped at 1.6× (`maxFontSizeMultiplier`) so layouts remain usable.

## Spacing, radius, elevation

- **Spacing:** 4-point scale (`spacing[1]` = 4px … `spacing[16]` = 64px). The screen gutter is 16px. The minimum touch target is 44px.
- **Radius:**

  | Token | Value | Use |
  |---|---|---|
  | `xs` | 4 | |
  | `sm` | 8 | Icon tiles |
  | `md` | 12 | Cards, inputs, buttons |
  | `lg` | 16 | |
  | `sheet` | 20 | Bottom-sheet top corners |
  | `pill` | 999 | Chips and badges only |

- **Elevation:** warm-neutral shadows.

  | Token | Use |
  |---|---|
  | `sm` | Segmented-control thumb |
  | `md` | Floating map buttons, elevated cards |
  | `lg` | Dialogs |
  | `sheet` | Bottom sheets |

## Components (mobile, `apps/mobile/src/components/ui`)

| Component | Notes |
|---|---|
| `Text` | Variant and semantic colour props only |
| `Button` | `primary`, `accent`, `secondary`, `ghost`, `danger`; sizes 36/44/52; `loading` and `disabled` states; icon support |
| `IconButton` | Accessible label required; `surface` (floating over map), `primary`, `ghost` |
| `TextField` | Label, helper, error (announced), prefix (e.g. +91), icon; 2px focus ring |
| `Card` | `outlined`, `elevated`, `muted`; optional press |
| `Chip` | Selectable filter / place chip, or static `brand` tag for match reasons |
| `StatusBadge` | Tone + label (dot + text) |
| `Avatar` | Initials fallback, verified badge |
| `ListRow` | Leading icon tile, title, subtitle, trailing slot; chevron when pressable |
| `SegmentedControl` | Tabs semantics |
| `Banner` | `info` / `success` / `warning` / `danger` inline notices |
| `EmptyState`, `ErrorState` | Optional action; action rendered only when provided |
| `Skeleton` | Pulse disabled under reduced motion |
| `Sheet` | Modal bottom sheet with grabber and safe-area padding |
| `Dialog` | Confirmation for consequential actions; destructive variant |
| `Screen` | Safe-area container with optional scroll |

Planned for Phase 3:

- Map primitives: route polyline, pickup/drop pins, user dot.
- A persistent draggable results sheet.
- `MatchScore` ring and `Timeline`.
- Tab bar styling.

All of these are already specified in the screen designs.

## Status vocabulary

User-facing labels for booking states are defined once in `@tripmate/ui` (`bookingStatusPresentation`). Mobile and admin therefore always agree.

| Status | Label |
|---|---|
| `REQUESTED` | Requested |
| `ACCEPTED` | Accepted |
| `CONFIRMED` | Confirmed |
| `IN_PROGRESS` | On the way |
| `DISPUTED` | Under review |

Money is always called a **contribution**, never a fare or price.

## Accessibility checklist

- Every interactive element has a role and label. Icon-only buttons require `accessibilityLabel` by type.
- Dialogs and sheets are modal (`accessibilityViewIsModal`). Errors use live regions.
- Touch targets are ≥ 44px. Small controls get `hitSlop`.
- Animations respect reduced-motion. Nothing essential is conveyed by motion.
- Malayalam text uses the Noto Sans Malayalam fallback on web. The mobile font fallback is the system font.
