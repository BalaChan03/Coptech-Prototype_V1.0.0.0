---
name: Coptech
description: Role-aware operations workspace with a clear, prototype-only access portal.
colors:
  primary: "#315efb"
  primary-deep: "#2149e5"
  primary-wash: "#edf2ff"
  login-copper: "#c4652b"
  login-copper-deep: "#a94c1f"
  login-copper-button: "#b85a25"
  login-copper-button-deep: "#9f4017"
  ink: "#182536"
  slate: "#192634"
  muted: "#66758a"
  soft: "#8491a2"
  line: "#e5eaf1"
  surface: "#ffffff"
  ground: "#f4f7fb"
  green: "#13845f"
  green-wash: "#eaf7f1"
  amber: "#ad6b11"
  amber-wash: "#fff5e7"
  red: "#b83f46"
  red-wash: "#fff0f0"
typography:
  display:
    fontFamily: "Manrope, sans-serif"
    fontSize: "clamp(38px, 4.1vw, 58px)"
    fontWeight: 600
    lineHeight: 1.11
    letterSpacing: "-0.065em"
  body:
    fontFamily: "Manrope, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    height: "44px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "16px"
---

# Design System: Coptech

## Overview

**Creative North Star: “Signal Glass”**

Coptech’s interface makes copper operations easy to scan: a visitor signs in as an approver or administrator and lands in a workspace centered on supplier pricing, booking position, lifting, price linking and exposure. Manrope, precise blue accents, warm copper data marks and a cool slate shell keep attention on operational status. The visual language is digitally native and deliberately calm rather than ornamental.

The sign-in portal follows the supplied copper-factory reference: a full-bleed, photoreal copper-mill backdrop beneath a dark readability overlay, left-side story and capability strip, and a crisp white access card on the right. Copper-orange is a local auth action/focus accent; the rest of the workspace keeps Signal Blue as its primary. Sign-in remains the only entry route. Password recovery is a two-step local reset for an active account: email first, then new/confirm password with independent visibility controls and a minimum of eight characters. The interface states that no email is sent. After sign-in, the retained dark slate navigation rail frames a cool-white copper-operations dashboard. Supplier and period filters shape market references, PNDL/DNPL positions, landing cost and SBI TT charts, division operations, product utilization, charges and alerts. The LME card includes three forward-month indicative references, explicitly disclosed as estimates rather than exchange settlements or a live futures curve. Administrators also have a User Management view for local account edits, reversible inactive status, fixed roles, and unconfigured privilege placeholders. Every dataset and action is clearly identified as illustrative, client-side prototype behavior.

**Key Characteristics:**
- Crisp electric blue signals primary actions, active selection and brand identity across the workspace; the auth surface uses its reference-led copper action accent.
- Cool slate navigation frames an open, low-noise operational work surface.
- Fine cool borders, Manrope typography, tabular figures and compact controls support fast scanning.
- Copper tones distinguish commodity/exposure data and the auth action accent; focus follows the surface (copper on auth, blue in the workspace).
- Prototype disclosures stay visible where decisions and access changes appear.

## Colors

Electric blue provides a distinctive Coptech signature; semantic green, amber and red remain reserved for status meaning. Copper accents mark the commodity and the reference-led login action without replacing the workspace brand.

### Primary
- **Signal Blue** (`#315efb`): Primary action, active navigation, brand mark and focused work.
- **Deep Signal** (`#2149e5`): Deeper emphasis and pressed/strong action contexts.
- **Blue Wash** (`#edf2ff`): Low-intensity selected and informational surfaces.

### Neutral
- **Ink** (`#182536`): Primary text on light surfaces.
- **Slate Rail** (`#192634`): Workspace navigation and dark framing.
- **Muted Slate** (`#66758a`): Supporting copy.
- **Soft Slate** (`#8491a2`): Secondary labels and quiet metadata.
- **Cool Line** (`#e5eaf1`): Card boundaries, dividers and table rules.
- **White Surface** (`#ffffff`): Forms, panels, and cards.
- **Cool Ground** (`#f4f7fb`): Main workspace canvas.

### Tertiary
- **Approval Green** (`#13845f`) and **Green Wash** (`#eaf7f1`): Approved/completed states.
- **Review Amber** (`#ad6b11`) and **Amber Wash** (`#fff5e7`): Waiting and time-sensitive states.
- **Return Red** (`#b83f46`) and **Red Wash** (`#fff0f0`): Returned/error states.

### Named Rules
**The Signal Rule.** Blue communicates brand, focus and primary action in the workspace; the auth route uses its local copper action/focus accent. Status colors keep their separate semantic meanings.

## Typography

**Display Font:** Manrope (with sans-serif fallback)
**Body Font:** Manrope (with sans-serif fallback)
**Label/Mono Font:** Manrope; monospace is not used as decoration.

**Character:** Geometric, compact and approachable. Strong titles establish each workspace; smaller labels and tabular figures keep status and amounts easy to scan.

### Hierarchy
- **Display** (600, `clamp(38px, 4.1vw, 58px)`, line-height 1.11): Sign-in story headline.
- **Headline** (700, about 24px): Workspace page titles.
- **Title** (600–700, 13–18px): Panels, request names and account labels.
- **Body** (400, 14px, line-height 1.5): Default reading size; dense metadata may be smaller where the CSS defines it.
- **Label** (600–700, 8–10px, tracked uppercase where appropriate): Navigation context, table headings and compact status metadata.

### Named Rules
**The Work-First Type Rule.** Keep page titles legible and primary; supporting labels never compete with them.

## Layout

The sign-in screen uses a full-bleed copper-mill photo with a dark overlay, a story/capability area on the left, and a white access card on the right. At 820px and below, the story stacks above the card and the decorative capability strip drops away; narrow screens retain demo access, disclosures, and touch-sized controls. The workspace still reflows at its existing 760px breakpoint and its navigation becomes a compact menu. The copper dashboard uses a dark, viewport-sticky left rail with Dashboard first and an administrator-only User Management link below it, a filterable slim top bar and a flexible cool-white canvas. Market context leads, followed by side-by-side PNDL/DNPL booking positions and a single shared account-balances card, paired price-reference charts, division operations, a horizontally scrollable product table, and charges plus alerts. User Management places a responsive paginated user directory directly below its heading and prototype disclosure; role/privilege placeholder panels follow. Add and Edit open a focus-managed modal, while the directory presents username, email, role, status and account actions in a desktop table that becomes stacked rows on narrow screens. Responsive rules are in `src/styles.css` at 1220px, 1060px, 960px, 820px, 760px and 520px.

## Elevation & Depth

Depth is restrained and functional: fine borders define panels, a small ambient shadow separates large white surfaces from the cool ground, and stronger menu shadows reserve elevation for popovers. The sign-in card is a crisp opaque layer with an offset soft shadow against the detailed mill photograph; there is no decorative glass treatment.

### Shadow Vocabulary
- **Soft Surface** (`0 12px 32px rgba(19, 38, 70, .07)`): Light separation for the portal and larger surfaces.
- **Menu Lift** (`0 18px 42px rgba(14, 33, 58, .16)`): Popover elevation.

**The Useful Depth Rule.** Translucency and shadow distinguish a real layer or active focus; do not add them as decoration.

## Shapes

Workspace cards and detail surfaces use gently rounded corners (12–13px); small controls use compact rounded corners (7–9px); the auth card uses a more open 20px radius. Thin cool borders do most of the structural work. Selected rows use a full, subtle outline and blue-tinted surface rather than a one-sided accent stripe.

## Components

### Buttons
- **Shape:** Compact rounded controls (8–10px); minimum primary and mobile icon control height is 44px where defined.
- **Primary:** Signal Blue fill with white label in the workspace; the login submit action uses a copper-orange fill with white label to match the supplied factory reference.
- **Hover / Focus:** Brief background/transform feedback; a clearly visible 3px focus outline with offset protects keyboard navigation (copper on auth controls, blue in the workspace).
- **Secondary:** White surface, cool border, restrained blue hover treatment.

### Chips
- **Style:** Small rounded pills with semantic, low-saturation backgrounds and readable status text.
- **State:** Waiting is amber, approved is green, returned is red; selection uses Blue Wash and a full boundary.

### Cards / Containers
- **Corner Style:** Gently rounded (12–13px).
- **Background:** White against the cool-ground canvas.
- **Shadow Strategy:** Hairline cool border first; ambient soft shadow only where it clarifies a large layer.
- **Internal Padding:** Usually 14–16px on desktop; responsive rules compact spacing on smaller screens.

### Inputs / Fields
- **Style:** Labeled white fields with icon affordance, cool border and rounded corners.
- **Focus:** Visible blue outline in the workspace and a copper border/ring on auth fields; inline validation stays associated with the relevant field.
- **Error / Disabled:** Errors are described near the field; loading sign-in state disables repeat submission.

### Navigation
- **Style:** Dark slate rail with text-and-icon controls and clear active state.
- **Mobile Treatment:** Rail becomes an accessible toggleable menu with an overlay; navigation labels remain visible when expanded.

### Access and User Management
- **Password recovery:** “Forgot password?” first asks for the account email and shows “Send reset password”; it does not send an email and advances only for a matching active account. The next step has new and confirmation password fields, independent accessible show/hide controls, an eight-character minimum, and “Save password.” A successful reset updates local browser state; state plainly that no email is sent and this is not production authentication.
- **Administrator directory:** The User Management navigation item follows Dashboard and appears only for the administrator role. Keep Add User at the heading’s upper-right; open the Add/Edit form in a focus-managed modal. The directory below the trigger identifies each user's username, email, one of the two fixed roles, readable Active/Inactive status, and Edit plus Deactivate/Reactivate actions, with working pagination and role filtering.
- **Account controls:** The modal uses labeled username, email, fixed-role dropdown and initial-password fields for a new account, with a Save action and inline validation. Email duplicates are rejected. Deactivation is reversible, while the signed-in user and last active administrator are protected.
- **Role linkage:** Approver and Administrator role cards show active/total user counts and a link to filter the directory. Privilege sections are explicit future placeholders; no permissions are configured or enforced by this client-side prototype.
- **Data boundary:** User records and password changes persist only in local browser storage. The interface discloses that these are demo records and not production authentication, account security, email delivery, or identity-provider controls.

### Auth Factory Backdrop
- **Style:** Use the supplied reference's photoreal copper production setting with a dark overlay, grounded left-side story, and an opaque white access card at the right.
- **Content:** The photo carries no embedded branding or interface text; the HTML layer owns the Coptech mark, headline, role shortcuts and form copy. Keep the four capability labels compact and hide that strip on narrow mobile screens.
- **Disclosure:** Client-only authentication, local reset, and the absence of email delivery remain explicit in the access card.

### Copper Operations Dashboard
- **Structure:** Preserve the sidebar with Dashboard navigation and, for administrators only, a User Management link immediately below it; put supplier, month and year filters in the workspace header. The supplier choices are Hindalco and Vedanta only.
- **Market context:** Show illustrative copper close, previous close, SBI TT and a trend graph before the PNDL/DNPL booking positions. Include the next three indicative monthly copper close references inside the LME card and disclose that they are sample estimates, not exchange settlements, a live feed, or a futures curve.
- **Booking position:** Present the seven booking, quantity and purchase/blockage metrics in each PNDL (Priced But Not Dispatched) and DNPL (Dispatched Not Priced) card, with progress labels in addition to color. Show opening and ledger balances together in one separate account-balance card.
- **Operations detail:** Follow the booking cards with Landing Cost OHLC and SBI TT charts, then requirement, booking, lifting and pricing by Wire, Cable, Profile Rod, Solar PV and LWI.
- **Utilization and follow-up:** Provide filterable booked/lifted/linked product totals, purchase utilization, blocked value and link status; show supplier/month charges and a concise alert list. CSV export follows the selected filters.
- **Data disclosure:** Use illustrative values only and state that no live market, bank, supplier or production data is connected.

## Do's and Don'ts

### Do:
- **Do** use Manrope and retain Signal Blue/cool slate/white in the workspace; reserve the reference-led copper accent for the auth surface.
- **Do** preserve visible field labels, keyboard focus, status words and touch-sized controls.
- **Do** label synthetic records and client-only changes as prototype behavior.
- **Do** use tint, a full outline or a leading icon for selection rather than a one-sided stripe.

### Don't:
- **Don't** imply that demo credentials, team controls, policy switches or approvals connect to production systems.
- **Don't** use status color alone; retain a readable status label.
- **Don't** introduce decorative translucency or shadow where there is no distinct layer.

## Dashboard themes (supplied mocks)

The signed-in dashboard follows the supplied “UI with Assets” mocks and ships two themes, switched from the profile menu and remembered per browser:

- **Navy (default):** industrial copper background, navy glass cards with a copper rim light, copper-gradient glyph tiles, amber price values, teal/green for favourable states, yellow for exposure.
- **Ivory:** bright factory background, frosted ivory cards, copper accents, grey lifting series.

Tokens live at the top of `src/dashboard/dashboard.css` (`.cd-app[data-theme=…]`); components only read tokens. Type is Lato for the dashboard (₹ falls back to Manrope) and Montserrat 800 for the wordmark. Mock imagery is shipped as optimised WebP in `src/assets/dashboard/`. After sign-in a themed sidebar (Coptech logo, Dashboard, User & role management for administrators) frames the workspace; the collapse button sits in the top bar left of the page title, and the light/dark switch sits between the alerts bell and the profile. On desktop windows of at least 1200 × 680 px the dashboard is a one-screen board: a 15-column grid whose sizes are written on a 1600 × 900 canvas and scaled by `--s` (the smaller of the width and height ratios), so nothing scrolls and proportions hold on any desktop. The shared period/supplier filters move into the top bar there; the per-section copies return in the scrolling layout used on smaller windows. User management (summary cards, then *Roles & privileges* and *Users* tabs with inline forms, grids and a module privilege matrix; role and privilege definitions live in `src/access.js`) uses the same cards, tiles and tokens (`src/dashboard/user-management.css`), with copper primary actions in both themes. The earlier Signal Blue dashboard and user-management styling is retired; the sign-in portal is unchanged.
