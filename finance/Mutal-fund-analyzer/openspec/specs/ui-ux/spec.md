# ui-ux Specification

## Purpose

Defines FundLens's cross-app layout, navigation, search command palette, accessible focus styling, and NAV chart CAGR conventions so desktop and laptop viewports remain uncluttered, aligned, and free of overlapping or clipped controls.

## Requirements

### Requirement: Non-Overlapping Responsive Navbar & Global Search Modal
The top navigation bar SHALL align to `max-w-7xl mx-auto px-4 sm:px-6`, keep all 8 desktop navigation links on a single line without wrapping or overlapping right-side controls, and provide a responsive search trigger (`Ctrl+K` / `Cmd+K`) opening a global search command modal with keyboard navigation (`↑`/`↓`, `Enter`, `Esc`), clear button, and popular presets.

#### Scenario: Laptop viewport width safety
- **WHEN** viewed at `1024px`–`1535px`
- **THEN** desktop nav links render without inline icons and the search trigger collapses to an icon button on `lg` (`1024px`–`1279px`) and a compact pill on `xl` (`1280px`–`1535px`)

#### Scenario: Nested route highlight on mobile menu
- **WHEN** the user visits `/categories/equity/large-cap` on mobile
- **THEN** the `Categories` link in the mobile menu displays the active highlight

### Requirement: Layered CSS & Input Focus Styling
Custom component classes (`.search-input`, `.glass-card`, `.fund-card`, `.metric-pill`, `.cat-badge`, `.compare-table`, `.disclaimer-bar`) SHALL be declared inside `@layer components`, and global `:focus-visible` outlines SHALL reside in `@layer base` scoped to non-input interactive elements so text inputs inside styled containers never display a stray outer rectangle.

#### Scenario: Search modal input focus
- **WHEN** the `Ctrl+K` search command modal opens and autofocuses the input
- **THEN** no outer amber outline rectangle overlaps the magnifying glass icon or modal borders

### Requirement: Consistent AI Navigation Route Aliases
`server/aiPrompts.js` SHALL advertise valid `App.jsx` routes (`/compare`, `/categories`, `/build-portfolio`, `/portfolio`, `/tools/sip`, `/tools/ter`, `/watchlist`, `/guide`, `/assistant`, `/fund/{schemeCode}`), and `useAIActions.js` SHALL alias legacy paths (`/build`, `/sip-calculator`, `/ter-calculator`) to their real counterparts.

#### Scenario: Legacy AI navigate action resolves cleanly
- **WHEN** an AI action emits `{ type: "navigate", to: "/sip-calculator" }`
- **THEN** `useAIActions` navigates to `/tools/sip` instead of falling through to `/`

### Requirement: NAVChart CAGR Metrics
`NAVChart` SHALL compute and display Compound Annual Growth Rate (`CAGR`) alongside absolute return for elapsed windows of at least `360` days in the header pill, drag-to-select range badge, and hover tooltip. Short windows (`1M`, `3M`, `6M`) MUST show absolute return only.

#### Scenario: 5Y period displays CAGR pill
- **WHEN** a fund has ~5 years of NAV history and the user selects `5Y`
- **THEN** the header displays both absolute return (`+XX.XX%`) and annualized CAGR (`+XX.XX% CAGR`)
