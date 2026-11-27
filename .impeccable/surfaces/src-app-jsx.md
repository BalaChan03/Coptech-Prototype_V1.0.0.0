---
version: 1
slug: "src-app-jsx"
primary_target: "src/App.jsx"
related_targets: ["src/styles.css"]
---

# Coptech Access Portal

Mode: Operate. Scope: sign-in and local password reset; the authenticated dashboards and their existing role checks remain unchanged.

Audience and task: Approvers enter the synthetic operations workspace as MD; administrators enter as Kumar Joseph. Sign-in remains the only public entry route. The required demo accounts are `approver@coptech` and `admin@coptech`, both initially using `welcome@123`. There is no sign-up and no production authentication. Account and password changes stay client-side.

## Direction contract

THESIS: Make the moment of entering copper operations feel grounded in the material itself: a real copper-mill scene carries the story while one quiet, readable access card keeps the task fast. The old blue split-scene is not the login reference; the rest of the workspace retains its established Signal Glass identity.
OWN-WORLD: Use the supplied copper-factory reference as the login's visual anchor: full-bleed photoreal copper production, a dark slate overlay for legible white story copy, and a crisp white access card. Copper-orange is reserved for login actions, focus, and small material cues; Manrope, the Coptech mark, labels, keyboard focus, and clear disclosure stay consistent with the product. The blue/cool-slate dashboard system is unchanged. No text, logo, or fake interface is embedded in the photograph.
STORY: The visitor can sign in as Approver or Administrator and lands in the existing role-appropriate dashboard, preserving account data and role restrictions. “Forgot password?” first asks for the account email and shows “Send reset password.” The button does not send email; it advances locally only for a matching active account. The second step shows new and confirm-password fields with independent show/hide controls and a “Save password” action. Both values must match and the new password must contain at least 8 characters. The successful change is stored locally and can be used on the next sign-in. Unknown or inactive accounts receive a clear inline error. No public sign-up is shown. Validation messages are associated with and focus the affected field; automatic first-field focus when a reset step opens is limited to fine-pointer devices to avoid unexpectedly opening a mobile keyboard.
FIRST VIEWPORT: On wide desktop, a realistic copper factory fills the background beneath a dark contrast overlay. The left side carries the Coptech mark, a concise copper-operations headline, short supporting copy, and a compact four-item capability strip. A crisp white card sits on the right with Coptech identity, visible Username and Password labels, independent password visibility and forgot-password controls, a copper sign-in button, two labeled demo-account shortcuts, and a readable client-side/no-production-authentication disclosure. A top-right metals-intelligence tagline echoes the supplied reference. At 820px and below, stack story then card; on narrow phones hide only the decorative capability strip/tagline and retain sign-in, reset actions, demo shortcuts, and disclosures without horizontal overflow.
FORM: Code-first Operate surface, matching the user's words: “i need the same ui as realestic for the login”; the attached copper-factory screen is the visual reference, while existing sign-in behavior is preserved and only reset becomes the requested two-step local flow. Signature interaction: active-account email advances to the distinct password step, which updates local client state. seed: none (pinned).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
