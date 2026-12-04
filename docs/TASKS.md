# [SSOT] TASKS.md - Central Registry & Task Tracker

> Single Source of Truth (SSOT) for orchestrating technical and functional tasks.
> Strict ceiling: 250 lines. Archives: `SPRINT_01_05_ARCHIVE.md`, `SPRINT_06_11_ARCHIVE.md`, `SPRINT_12_23_ARCHIVE.md`, `SPRINT_24_31_ARCHIVE.md`.

---

## Synthetic Kanban View

```
+-------------------------+  +-------------------------+  +-------------------------+
| [>] IN PROGRESS         |  |  [?] ROADMAP            |  |       [X] ARCHIVES      |
+-------------------------+  +-------------------------+  +-------------------------+
|                         |  |                         |  | [x] SP 01..41 (Archived)|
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

## Completed Sprint 46: OpenRouter Active Free NVIDIA Nemotron 3.5 Cascade

- [x] **`TASK-AI-05` - Switch OpenRouter to NVIDIA Nemotron 3.5 Lightning & Super VL (Free)**
  - **Target files:** `src/lib/openrouter.ts`
  - **Criteria:** [x] Replaced deprecated `nvidia/llama-3.1-nemotron-70b-instruct` with active `nvidia/nemotron-3.5-lightning:free` (primary) and `nvidia/nemotron-3.5-super-vl:free` (fallback); commented legacy `.env` line and verified live HTTP 200 + `run_fullstack_eval.py --quick`.

---

## Completed Sprint 45: Notification Settings Enforcement, JSON Changelog, What's New & Settings UI

- [x] **`TASK-NOTIF-01` - Enforce Notification Preferences & Wire System Update Alerts**
  - **Target files:** `src/app/actions/notification-management.ts`, `src/app/actions/quote-management.ts`, `src/lib/health-check.ts`, `tests/unit/changelog-notifications.test.ts`
  - **Criteria:** [x] Read `SystemSettings` (`notifyNewQuoteEmail`, `notifySystemUpdates`) in admin notifications, quote admin emails, and critical outage alerts; exposed `whatsNew` state + `acknowledgeChangelogUpdateAction` backed by `AdminNotificationRead`.

- [x] **`TASK-NOTIF-02` - Keyed JSON Changelog, `/admin/changelog` Page & Header `!` What's New Modal**
  - **Target files:** `src/data/changelog.json`, `src/lib/changelog.ts`, `src/components/features/admin/AdminWhatsNew.tsx`, `src/components/features/admin/ChangelogViewer.tsx`, `src/app/admin/changelog/page.tsx`, `src/app/admin/layout.tsx`, `src/components/features/admin/SidebarContent.tsx`
  - **Criteria:** [x] Created keyed JSON changelog distilled from sprint history; rendered `/admin/changelog` with filters/search; displayed header `!` indicator with "What's New" tooltip during 14-day freshness window and interactive update modal linked to `notifySystemUpdates`.

- [x] **`TASK-SET-01` - Redesign Admin Settings Interface (`/admin/settings`)**
  - **Target files:** `src/app/admin/settings/components/SettingsClient.tsx`
  - **Criteria:** [x] Upgraded Settings UI styling (executive header banner, clean pill tabs, `?tab=` deep-link support, Active/Inactive status pills on toggles, updated AI model labels, direct link to `/admin/changelog`) and verified with `vitest` (`4/4`), `pnpm next build` (`36/36`), and RSI eval (`100/100` PASS).

---

## Completed Sprint 43: Human-First Support Chat Agent, Real DB Tracking & Rich UI Blocks

- [x] **`TASK-SUP-03` - Fix Premature Robot Fallback, Real DB Quote Lookup & Anti-Hallucination**
  - **Target files:** `src/lib/gemini.ts`, `src/lib/openrouter.ts`, `src/app/actions/ai-actions.ts`, `src/lib/support-agent/mock-responses.ts`, `src/hooks/useSupportChat.ts`
  - **Criteria:** [x] Fixed JSON truncation/`<think>` parsing traps (`maxOutputTokens: 2048`, `stripAiThinkingTags`, `recoverSupportPayloadFromRawText`); removed fabricated `HBC-...` status in robot mode; wired real `lookupQuoteStatusTool` (requiring reference + email/phone verification) for both AI and Robot modes.

- [x] **`TASK-SUP-04` - Human Advisor Persona, AI-Triggered Rich Blocks (`TutorialCard`) & Tests**
  - **Target files:** `src/lib/support-agent/knowledge.ts`, `src/hooks/useSupportChat.ts`, `tests/unit/support-agent-human.test.ts`
  - **Criteria:** [x] Rewrote system prompt to a warm human advisor persona with 10-turn memory; allowed AI responses to trigger `TutorialCard` (`tutorialId`) just like Robot mode; verified with `vitest` (`9/9`), `pnpm next build`, and RSI eval (`100/100` PASS).

---

## Completed Sprint 44: End-to-End Newsletter System (Subscription, Double Safety & Admin)

- [x] **`TASK-NWS-01` - Newsletter Backend, Rate-Limited Subscription, Welcome Email & Unsubscribe**
  - **Target files:** `prisma/schema.prisma`, `src/app/actions/newsletter-actions.ts`, `src/app/api/newsletter/unsubscribe/route.ts`, `tests/unit/newsletter.test.ts`
  - **Criteria:** [x] Added `NewsletterSubscriber` model synced to Supabase PostgreSQL; implemented Zod-validated, rate-limited & idempotent `subscribeNewsletterAction` sending an HBC-branded welcome email with 1-click unsubscribe link via `/api/newsletter/unsubscribe`.

- [x] **`TASK-NWS-02` - Functional Footer Newsletter Form & Admin Subscribers/Broadcast Panel**
  - **Target files:** `src/components/layout/Footer.tsx`, `src/app/admin/contacts/page.tsx`, `src/app/admin/contacts/components/ContactsDashboardView.tsx`, `src/components/features/admin/NewsletterAdminPanel.tsx`, `tests/unit/newsletter.test.ts`
  - **Criteria:** [x] Wired real submit/loading/success/error states in `Footer.tsx`; added Admin Newsletter tab in `/admin/contacts` with KPIs, CSV export, subscriber deletion, and batched campaign broadcast; verified with `vitest` (`4/4`), `pnpm next build`, and RSI eval (`100/100` PASS).

---

## Completed Sprint 42: Contact Form Email Delivery & Gmail SMTP Uptime Monitoring

- [x] **`TASK-CNT-01` - Deliver Real Admin & Visitor Emails on `/contact` Submission**
  - **Target files:** `src/app/actions/contact.ts`, `tests/unit/contact-and-health.test.ts`
  - **Criteria:** [x] Sent HTML/text admin notification (`replyTo` sender) and visitor confirmation email via `sendTransactionalEmail` (Resend -> Gmail SMTP cascade) on `sendContactMessageAction`, escaping HTML and sanitizing CRLF headers.

- [x] **`TASK-OPS-01` - Add Live Gmail SMTP Dependency Probe & Diagnostics on `/admin/status`**
  - **Target files:** `src/lib/health-check.ts`, `src/app/actions/health-actions.ts`, `src/components/features/status/StatusDashboard.tsx`, `tests/unit/contact-and-health.test.ts`
  - **Criteria:** [x] Probed Gmail SMTP (`nodemailer.verify()` with 3s timeout) in `getSystemHealthReport`, displayed Gmail SMTP status badge & diagnostics in `StatusDashboard`, enabled test email button when either Resend or Gmail SMTP is configured, and verified with `vitest` (`2/2`), `pnpm next build`, and RSI eval (`100/100` PASS).

---

> Sprints 32–41 archived (`docs/archive/tasks/SPRINT_32_37_ARCHIVE.md` + Kanban).
