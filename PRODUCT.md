# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
delegated: React with npm, as requested for a quick clickable prototype.

## Users

Approvers review and decide on requests; administrators use a role-specific operations workspace. This prototype demonstrates those two roles only.

## Product Purpose

Coptech is represented here as an application prototype for signing in and entering an approver or administrator experience. Prototype success means a visitor can sign in with one of the provided demo accounts, reach the corresponding role-specific dashboard, interact with demonstration controls, and sign out.

## Capabilities and Constraints

- Sign-in only; there is no sign-up flow.
- Demo accounts: `approver@coptech` and `admin@coptech`; both use `welcome@123`.
- Client-side demo authentication only. These credentials are for this prototype and are not production security.
- The dashboard data is synthetic prototype content; no real approval, administration, or persistence backend was specified.

## Evidence on Hand

The user supplied two role/account pairs and one shared password. No production identity provider, real operational records, legal claims, brand assets, or backend was supplied; the prototype must not imply these exist.

## Product Principles

- Make the active role clear and keep its path specific to that role.
- Make demo interaction safe and reversible, with a clear return to sign-in.
- Keep prototype data and client-side authentication clearly distinct from a production system.
