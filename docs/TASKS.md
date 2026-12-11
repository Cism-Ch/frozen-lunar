# [SSOT] TASKS.md - Central Registry & Task Tracker

> Single Source of Truth (SSOT) for orchestrating technical and functional tasks.
> Strict ceiling: 250 lines. Archives: `SPRINT_01_05_ARCHIVE.md`, `SPRINT_06_11_ARCHIVE.md`, `SPRINT_12_23_ARCHIVE.md`, `SPRINT_24_31_ARCHIVE.md`.

---

## Synthetic Kanban View

```
+-------------------------+  +-------------------------+  +-------------------------+
| [>] IN PROGRESS         |  |  [?] ROADMAP            |  |       [X] ARCHIVES      |
+-------------------------+  +-------------------------+  +-------------------------+
|                         |  |                         |  | [x] SP 01..46 (Archived)|
|                         |  |                         |  | [x] TASK-WEB-01..03     |
|                         |  |                         |  | [x] TASK-SUP-05..06     |
|                         |  |                         |  | [x] TASK-COP-01..04     |
|                         |  |                         |  | [x] TASK-UX-01..03      |
|                         |  |                         |  | [x] TASK-DB-07..09      |
|                         |  |                         |  | [x] TASK-QA-05          |
|                         |  |                         |  | [x] TASK-UI-18          |
|                         |  |                         |  | [x] TASK-MAIL-01..02    |
|                         |  |                         |  | [x] TASK-SEC-07..17     |
|                         |  |                         |  | [x] TASK-PERF-03..04    |
|                         |  |                         |  | [x] TASK-SUP-03..04     |
|                         |  |                         |  | [x] TASK-PRT-01..02     |
|                         |  |                         |  | [x] TASK-CNT-01         |
|                         |  |                         |  | [x] TASK-OPS-01         |
|                         |  |                         |  | [x] TASK-NWS-01..02     |
|                         |  |                         |  | [x] TASK-NOTIF-01..02   |
|                         |  |                         |  | [x] TASK-SET-01         |
|                         |  |                         |  | [x] TASK-AI-05          |
|                         |  |                         |  | [x] TASK-CHAT-01..02    |
|                         |  |                         |  | [x] TASK-FDB-01..02     |
|                         |  |                         |  | [x] TASK-QFLOW-01..03   |
+-------------------------+  +-------------------------+  +-------------------------+
```

---

## Completed Sprint 61: Web Compliance (Sitemap, Robots, Copyright/Cism-Ch, Dynamic Socials) & CI/CD Fix

- [x] **`TASK-WEB-01` - Configurable Social Links in `SystemSettings` & Admin Settings UI**
    - **Target files:** `prisma/schema.prisma`, `src/app/actions/settings-actions.ts`, `src/app/admin/settings/components/SettingsClient.tsx`
    - **Criteria:** [x] Added optional `socialFacebook`/`socialX`/`socialLinkedin`/`socialInstagram` fields to `SystemSettings` synced to Supabase, validated `https://` URLs via Zod, exposed in `/admin/settings` (Company tab) and `getPublicSocialLinksAction()`.

- [x] **`TASK-WEB-02` - Web Compliance Audit Fixes (Sitemap, Robots, Manifest, JsonLd, Metadata, Footer `Cism-Ch` & CGV)**
    - **Target files:** `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/manifest.ts`, `src/app/layout.tsx`, `src/components/layout/JsonLd.tsx`, `src/components/layout/Footer.tsx`, `src/app/legal/cgv/page.tsx`
    - **Criteria:** [x] Unified `.ci` domain fallback, added `/flotte`, `/partenaires`, `/legal/charte-qualite-securite`, `/status` to sitemap, disallowed `/espace-client/` & `/auth/` in robots, added `manifest.ts`, fixed 404 logo in `JsonLd`, rendered only configured social links in Footer with `Cism-Ch` signature & fixed CGV revision date.

- [x] **`TASK-WEB-03` - Fix CI/CD Pipeline (`support-interactive.test.ts` & Prettier Formatting Across Repo)**
    - **Target files:** `tests/unit/support-interactive.test.ts`, formatted repo files
    - **Criteria:** [x] Aligned `support-interactive.test.ts:56` assertion, ran `pnpm format` so `pnpm format:check` passes with 0 warnings, verified `pnpm lint`, `pnpm type-check`, `pnpm build`, `security_audit`, and `--sprint-gate`.

---

## Completed Sprint 60: Support AI Passenger & Staff Transport Knowledge + Guided Quote Branch

- [x] **`TASK-SUP-05` - Add Staff & Passenger Transport (Bus 64 / Coaster 30) to Support AI Knowledge, Keywords & Tutorials**
    - **Target files:** `src/lib/support-agent/knowledge.ts`, `src/lib/support-agent/config.ts`, `src/lib/support-agent/tutorials.ts`
    - **Criteria:** [x] Documented passenger/staff transport fleet (Bus 64 places, Minibus Coaster 30 places, utility vehicles, `/flotte`) in SSOT `HBC_KNOWLEDGE_BASE`, added keywords so Robot mode recognizes bus/minibus/navette/passager queries, and updated `services-overview` tutorial.

- [x] **`TASK-SUP-06` - Add Dedicated `passenger` Branch to Guided Chat Quote Flow, Zod Schema & Unit Tests**
    - **Target files:** `src/lib/quote-storage.ts`, `src/app/actions/quote-management.ts`, `src/lib/support-agent/quote-flow.ts`, `tests/unit/quote-flow-ux.test.ts`
    - **Criteria:** [x] Added `"passenger"` category + 5 passenger-specific questions (headcount, vehicle, trip type, duration, urgency) in `quote-flow.ts`, aligned `QuoteSupplementaryInfo` & Zod `supplementaryInfoSchema`, passed `14/14` unit tests, `typecheck`, `lint`, `security_audit`, `--sprint-gate`, and `ship-integrity-gate`.

---

## Completed Sprint 59: Espace Client Quote Cards, "Dupliquer ce devis" & Client/Admin Chat Separation

- [x] **`TASK-UX-01` - Strict Server-Side Chat Role Separation (`asRole` Anti-Spoofing) & Clean HBC Ref**
    - **Target files:** `src/app/actions/thread-actions.ts`, `tests/unit/order-chat-role.test.ts`
    - **Criteria:** [x] Enforced `CLIENT` server-side for non-admins regardless of `asRole`; allowed admin `asRole: "client"` on `/espace-client` without triggering `HUMAN_TAKEOVER`; used `formatQuoteReference` and `"Assistant HBC"` (zero `"Nemotron"` leak).

- [x] **`TASK-UX-02` - Distinct Client Messaging vs Admin Operator Console in `OrderChat`**
    - **Target files:** `src/components/features/client/OrderChat.tsx`
    - **Criteria:** [x] Separated Client UI ("Messagerie de votre dossier", "Conseiller en ligne" / "Assistant HBC 24/7", "Parler à un conseiller humain" button) from Admin Console (operator header, takeover toggle, 3 quick reply templates).

- [x] **`TASK-UX-03` - Redesign Espace Client Quote Cards, "Dupliquer ce devis" CTA & Detail Status Badge**
    - **Target files:** `src/components/features/client/ClientSpaceDashboard.tsx`, `src/app/espace-client/quotes/[id]/page.tsx`, `src/data/changelog.json`
    - **Criteria:** [x] Restructured quote cards into 3 responsive zones (Header/Body/Footer), renamed "Recommander (1-Clic)" to "Dupliquer ce devis" (`Copy`), unified `<QuoteStatusBadge />` on list & detail page, passed `4/4` tests, `pnpm next build` (`37/37`), `run_fullstack_eval.py --quick` (`100/100 PASS`), and `--sprint-gate`.

---

## Completed Sprint 58: Reliable Admin AI Copilot & Recurring Admin Operations

- [x] **`TASK-COP-01` - Tolerant Entity Resolver (`HBC-...` / Short Ref / CUID / Name)**
    - **Target files:** `src/lib/admin-copilot-resolver.ts`
    - **Criteria:** [x] Resolved quotes by full `HBC-YYYY-HHMMSS-XXXXXX` trackingCode, short fallback `HBC-XXXXXX`, or CUID `id`; resolved vehicles by `id`/`slug`/`name` and partners by `id`/`companyName`.

- [x] **`TASK-COP-02` - Copilot Multi-Turn Context, Full Read-Only Scope & 10 Recurring Admin Tools**
    - **Target files:** `src/app/actions/admin-agent-actions.ts`
    - **Criteria:** [x] Added 6-turn history, targeted lookup on `HBC-...`/email, full read context (Quotes, Vehicles, Partners, ContactMessages, CustomerFeedbacks, active 24h bans), `maxOutputTokens: 1400`, `stripAiThinkingTags`, and 10 Zod-validated modal-confirmed tools (`update_quote_status` delegating to `updateQuoteStatusAction` with `amount` saved first & mandatory `reason` for `PENDING`).

- [x] **`TASK-COP-03` - Upgrade `AdminCopilotClient` UX (History, Clickable Links, Quick Prompts & Modal Details)**
    - **Target files:** `src/components/features/admin/AdminCopilotClient.tsx`
    - **Criteria:** [x] Sent 6-turn history, rendered clickable `href` dataItems, added unread contacts / feedbacks / active bans quick prompts, showed detailed confirmation preview, used uniform `Badge size="sm"`.

- [x] **`TASK-COP-04` - Unit Tests & Verification Gate for Sprint 58**
    - **Target files:** `tests/unit/admin-agent.test.ts`
    - **Criteria:** [x] Covered tolerant `HBC-...` resolution, `update_quote_status` with `amount` + `reason` + email delegation, `mark_contacts_read`, `unban_rate_limit`, `update_feedback_status`, and non-admin guard; passed `6/6` tests, `pnpm next build` (`37/37`), and `run_fullstack_eval.py --quick` (`100/100 PASS`).

---

## Completed Sprint 57: Invariant Quote Status Emails, Delivery Tracker & Pending-Cause Modal

- [x] **`TASK-MAIL-01` - Auto-Send Invariant `QuoteStatusUpdateEmail` (Validated/Rejected/Pending) & Persist Delivery Status**
    - **Target files:** `src/components/emails/QuoteStatusUpdateEmail.tsx`, `src/lib/qstash.ts`, `src/app/api/workflow/email/route.ts`, `src/lib/quote-storage.ts`, `src/app/actions/quote-management.ts`
    - **Criteria:** [x] Extended invariant React Email template & schemas to support `VALIDATED`, `REJECTED`, and `PENDING` (with reason); auto-sent in `updateQuoteStatusAction(id, status, reason?)`, persisted `supplementaryInfo.statusEmailDelivery`, and exposed `resendQuoteStatusEmailAction`.

- [x] **`TASK-MAIL-02` - Replace AI Email Buttons With `QuoteEmailDeliveryCard` & Reinforced Cause Modal + Unit Tests**
    - **Target files:** `src/components/features/admin/QuoteEmailDeliveryCard.tsx`, `src/components/features/admin/QuoteStatusConfirmDialog.tsx`, `src/app/admin/quotes/[id]/page.tsx`, `src/data/changelog.json`, `tests/unit/quote-status-email.test.ts`
    - **Criteria:** [x] Replaced AI validation/refusal email draft buttons with `QuoteEmailDeliveryCard` (real status badge + 1-click resend); reinforced status confirmation modal with preset/custom cause selector (required for `En attente`); passed `5/5` tests, `pnpm next build` (`37/37`), `run_fullstack_eval.py --quick` (`100/100 PASS`), and `--sprint-gate`.

---

## Completed Sprint 56: Responsive Uniform Status Badges & Fluid Font Scaling

- [x] **`TASK-UI-18` - Uniform Height/Width, Single-Line Wrap Guard & Fluid Font Scaling on Status Badges**
    - **Target files:** `src/components/ui/badge.tsx`, `src/components/features/admin/QuoteStatusBadge.tsx`, `src/app/admin/contacts/components/ClientDirectory.tsx`, `src/app/admin/contacts/components/ContactMessagesInbox.tsx`, `src/components/features/partners/AdminPartnersClient.tsx`, `src/components/features/admin/FeedbackAdminBoard.tsx`, `src/components/features/status/StatusDashboard.tsx`, `src/components/features/client/ClientKycSection.tsx`, `src/components/features/client/ClientSpaceDashboard.tsx`
    - **Criteria:** [x] Added `whitespace-nowrap`, `shrink-0`, `w-fit`, `justify-center`, uniform `size` heights (`h-5`/`h-6`/`h-7`) and fluid `clamp()` font scaling in `Badge`; enforced uniform `min-w` across status badge groups so "En attente" stays strictly on 1 line; replaced duplicate `ClientDirectory` quote badge with `QuoteStatusBadge`; passed `pnpm next build` (`37/37`), `run_fullstack_eval.py --quick` (`100/100 PASS`), and `ship-integrity-gate --diff-only`.

---

## Completed Sprint 55: Full CI Test Suite Green Alignment

- [x] **`TASK-QA-05` - Realign 5 Legacy Unit Tests With Sprints 42–48 Production Behavior**
    - **Target files:** `tests/unit/openrouter.test.ts`, `tests/unit/health-check.test.ts`, `tests/unit/admin-search-notifications.test.ts`, `tests/unit/support-agent-compliance.test.ts`, `tests/unit/support-chat-tracking.test.ts`
    - **Criteria:** [x] Realigned all 5 legacy unit test mocks/assertions with current production invariants; achieved **40/40 test files, 177/177 tests PASS** and `run_fullstack_eval.py --quick` (`100/100 PASS`).

---

## Completed Sprint 54: Zero-Regression Prisma 7.10.1 Migration (`@prisma/adapter-pg`)

- [x] **`TASK-DB-07` - Upgrade to Prisma 7.10.1, `prisma.config.ts`, `@prisma/adapter-pg` Singleton & Hygiene**
    - **Target files:** `package.json`, `pnpm-lock.yaml`, `prisma.config.ts`, `prisma/schema.prisma`, `src/lib/prisma.ts`, `next.config.ts`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.mjs`, `.prettierignore`, `.gitignore`
    - **Criteria:** [x] Upgraded to `prisma@7.10.1` + `@prisma/adapter-pg@7.10.1` + `pg`, generated into `../generated/prisma`, ignored generated dir in ESLint/Prettier/Git, added `serverExternalPackages`, patched transitive `cross-spawn`/`fast-uri` CVEs.

- [x] **`TASK-DB-08` - Unify All 30 `@prisma/client` Imports, Admin Scripts & GitHub CI**
    - **Target files:** `scripts/check-db-health.mjs`, `scripts/reset-admin-password.ts`, `scripts/test-admin-login.ts`, `.github/workflows/ci.yml`, `tests/setup.ts`, `src/**`, `tests/**`
    - **Criteria:** [x] Routed all 30 imports to `@/generated/prisma/client` (and `@/generated/prisma/browser` for `"use client"` components), refactored `check-db-health.mjs` on `pg.Pool`, masked password output in `test-admin-login.ts`, bumped CI to Node 22.

- [x] **`TASK-DB-09` - Live Supabase Validation, Better-Auth Check, Full Test Suite & 0 CVE Gate**
    - **Target files:** `docs/TASKS.md`, `src/data/changelog.json`
    - **Criteria:** [x] Passed live Supabase `check:db` & `PrismaPg` query, `error-handler`/`security-hardening`/`quote-actions` Vitest suites, `pnpm next build` (`37/37`), `pnpm audit --prod --audit-level=high` (`0` CVEs), `run_fullstack_eval.py --quick` (`100/100 PASS`), and `--sprint-gate`.

---

## Completed Sprint 53: Admin IP Unban Console & New-IP Admin Login Alerts

- [x] **`TASK-SEC-16` - Admin Security Console: List Active 24h Bans & 1-Click Unban**
    - **Target files:** `src/lib/rate-limit.ts`, `src/app/actions/health-actions.ts`, `src/components/features/status/StatusDashboard.tsx`, `src/data/changelog.json`, `tests/unit/admin-security-console.test.ts`
    - **Criteria:** [x] Exposed `listActiveRateLimitBans()` & `unbanRateLimitEntry()` (Redis + memory fallback), wired admin-guarded Server Actions, and rendered the 1-click unban security panel on `/admin/status`.

- [x] **`TASK-SEC-17` - Non-Blocking Admin New-IP Login Security Email Alert**
    - **Target files:** `src/lib/admin-security-alerts.ts`, `src/lib/auth.ts`, `tests/unit/admin-security-console.test.ts`
    - **Criteria:** [x] Added `databaseHooks.session.create.after` detecting unseen IPs on `role === "admin"` login (30d Redis/memory set) with non-blocking `AdminAlertEmail`; verified `6/6` tests, `pnpm next build` (`37/37`), `100/100` RSI eval & guardrail PASS.

---

## Completed Sprint 52: Invisible Honeypot Anti-Bot & Production CVE Remediation

- [x] **`TASK-SEC-14` - Add Zero-Friction Honeypot Anti-Bot Trap on Contact & Newsletter Forms**
    - **Target files:** `src/app/actions/contact.ts`, `src/app/contact/page.tsx`, `src/app/actions/newsletter-actions.ts`, `src/components/layout/Footer.tsx`, `tests/unit/honeypot-antibot.test.ts`
    - **Criteria:** [x] Silently discarded bot submissions when hidden `website` honeypot field is filled (zero DB write, zero email sent, zero friction for real users); verified `2/2` PASS.

- [x] **`TASK-SEC-15` - Audit & Remediate High/Critical Production Dependency CVEs**
    - **Target files:** `package.json`, `pnpm-lock.yaml`
    - **Criteria:** [x] Remediated 40 advisories (12 high) down to **0 known vulnerabilities** (`pnpm audit --prod --audit-level=high`) via semver-safe `pnpm.overrides` + `vite@^8.1.6`; verified `pnpm next build` (`37/37`) and RSI eval (`100/100` PASS).

---

## Completed Sprint 51: Auth Brute-Force Shield, `trustedOrigins` & Supabase RLS Lockdown

- [x] **`TASK-SEC-12` - Wrap `/api/auth/[...all]` with 3-Tier Rate-Limit & Strict `trustedOrigins`**
    - **Target files:** `src/app/api/auth/[...all]/route.ts`, `src/lib/auth.ts`, `tests/unit/auth-shield.test.ts`
    - **Criteria:** [x] Enforced progressive 3-tier `checkRateLimit` on `POST /api/auth/sign-in/*`, `sign-up/*` & reset with `429` + `Retry-After`; configured explicit `trustedOrigins` in `src/lib/auth.ts`; verified `2/2` PASS.

- [x] **`TASK-SEC-13` - Enable Row Level Security (RLS) Across All Public Supabase Tables**
    - **Target files:** `prisma/rls_lockdown.sql`
    - **Criteria:** [x] Executed `prisma/rls_lockdown.sql` on Supabase PostgreSQL enabling `ROW LEVEL SECURITY` across 100% of public tables; verified `100/100` RSI PASS.

---

## Completed Sprint 50: Progressive 3-Tier Rate-Limiting (Cooldown + 24h Ban) & S3 Upload Hardening

- [x] **`TASK-SEC-09` - Progressive 3-Tier Rate-Limit Engine (Window -> Cooldown -> 24h Daily Ban)**
    - **Target files:** `src/lib/rate-limit.ts`
    - **Criteria:** [x] Upgraded `checkRateLimit` with escalating cooldowns (2 min -> 15 min), 24h daily ban at strike 3, optional `dailyLimit` cap, accurate `retryAfterSeconds` TTL, formatted French messages, and local memory fallback.

- [x] **`TASK-SEC-10` - Harden S3 Upload Routes (`POST /api/upload` & `getPresignedUploadUrlAction`)**
    - **Target files:** `src/app/api/upload/route.ts`, `src/app/actions/upload-management.ts`
    - **Criteria:** [x] Unified both upload paths on `s3-upload` progressive limit (12/10m, 40/24h, `Retry-After` header), aligned max size (4 MB) & `fleet-images` PDF block, enforced MIME-matched extensions + `crypto.randomUUID()` keys, and added early `Content-Length` 413 guard.

- [x] **`TASK-SEC-11` - Enforce Progressive Limits Across All Sensitive Forms & Regression Tests**
    - **Target files:** `src/app/actions/partner-actions.ts`, `src/app/actions/quote-management.ts`, `src/app/actions/contact.ts`, `src/app/actions/newsletter-actions.ts`, `src/app/actions/feedback-actions.ts`, `src/app/actions/auth-actions.ts`, `tests/unit/rate-limit-progressive.test.ts`
    - **Criteria:** [x] Replaced ad-hoc partner rate-limit with IP + email progressive limits; wired daily caps & formatted cooldown/ban messages across all sensitive forms; verified with `vitest` (`10/10`), `pnpm next build` (`37/37`), and RSI eval (`100/100` PASS).

---

## Completed Sprint 49: Guided Chat Quote Overhaul (Zero Emoji/Stars, Inline Map LocationPicker, Profile Autofill & Closing Confirmation)

- [x] **`TASK-QFLOW-01` - Strip Emojis/Raw `*`, Render Rich Typography & Structured Summary Card**
    - **Target files:** `src/lib/support-agent/quote-flow.ts`, `src/components/features/support/ChatMessage.tsx`, `src/components/features/support/components/ChatMessagesList.tsx`
    - **Criteria:** [x] Eliminated all raw emojis and literal `*`/`**` characters from guided quote steps and summary; rendered `**bold**` cleanly in `ChatMessage` and displayed a structured `QuoteSummaryCard` with Lucide icons.

- [x] **`TASK-QFLOW-02` - Inline `LocationPicker` (Map/GPS/Search) & Client Profile Autofill**
    - **Target files:** `src/components/features/support/components/ChatMessagesList.tsx`, `src/hooks/useSupportChat.ts`, `src/lib/support-agent/quote-flow.ts`
    - **Criteria:** [x] Embedded `LocationPicker` (interactive map, GPS, Photon search) directly in chat for `pickup` and `dropoff` steps with saved-address quick-select pills; added 1-click profile autofill for signed-in clients (`fullName`, `email`, `phone`, default addresses) and quick date presets.

- [x] **`TASK-QFLOW-03` - AI Closing Conclusion, End-of-Chat Confirmation & Tests**
    - **Target files:** `src/hooks/useSupportChat.ts`, `tests/unit/quote-flow-ux.test.ts`
    - **Criteria:** [x] Added warm closing conclusion after quote creation asking explicit confirmation to close the chat ("Oui, clôturer la discussion") or continue ("J'ai une autre question"); verified with `vitest` (`7/7`), `pnpm next build` (`37/37`), and RSI eval (`100/100` PASS).

---

## Completed Sprint 47: Support Chat Resilience, Adaptive Mediation & Persona Stress-Tests

- [x] **`TASK-CHAT-01` - Circuit-Breaker Multi-Provider AI Cascade (Anti-Robot Fallback)**
    - **Target files:** `src/lib/gemini.ts`, `src/lib/openrouter.ts`, `src/hooks/useSupportChat.ts`
    - **Criteria:** [x] Added 60s circuit-breaker per failing Gemini model, disabled verbose Nemotron 3.5 reasoning (`reasoning: { enabled: false }`) so failover to NVIDIA Nemotron 3.5 Lightning responds in ~1.8s with zero Robot Mode drop.

- [x] **`TASK-CHAT-02` - Nuanced Persona (Adjacent Topics, Conflict Mediation, Polite Reframing) & Stress Tests**
    - **Target files:** `src/lib/support-agent/knowledge.ts`, `tests/unit/support-chat-resilience.test.ts`
    - **Criteria:** [x] Updated system prompt for logistics-adjacent dialogue, conflict mediation, and polite off-topic reframing; validated with unit tests and live 4-scenario stress benchmark.

---

## Completed Sprint 48: Conversational Feedback Capture (With Confirmation) & Dedicated Admin Feedback Hub

- [x] **`TASK-FDB-01` - Feedback DB Model, AI Intent Detection & Confirmed Capture Flow in Chat**
    - **Target files:** `prisma/schema.prisma`, `src/app/actions/feedback-actions.ts`, `src/lib/gemini.ts`, `src/hooks/useSupportChat.ts`, `tests/unit/chat-feedback.test.ts`
    - **Criteria:** [x] Added `CustomerFeedback` model synced to Supabase PostgreSQL; detected feedback intent in chat with explicit confirmation buttons ("Oui, transmettre" / "Non merci"), persisting label & normalized contextual tags.

- [x] **`TASK-FDB-02` - Dedicated Admin Menu `/admin/feedback` (Labels, Tags, Filters & Notifications)**
    - **Target files:** `src/app/admin/feedback/page.tsx`, `src/components/features/admin/FeedbackAdminBoard.tsx`, `src/components/features/admin/SidebarContent.tsx`, `src/app/actions/notification-management.ts`
    - **Criteria:** [x] Added dedicated "Avis & Retours" sidebar menu & `/admin/feedback` page with label/tag/status filters and unread feedback alerts in `AdminNotifications`; verified with `vitest` (`4/4`), `pnpm next build` (`37/37`), and RSI eval (`100/100` PASS).

---

> Sprints 32–46 archived (`docs/archive/tasks/SPRINT_32_37_ARCHIVE.md` + Kanban).
