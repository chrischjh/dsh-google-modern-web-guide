# Modern Web Guidance

Search and retrieve standardized modern web best practices at the **start** of implementing or updating any web UI, CSS layout/animation, or client-side JS logic (dates/timezones, sanitization, performance, accessibility, UX fixes), before writing ad-hoc solutions or adding dependencies. This DSH setup exposes the corpus through local tools — no `npx`, no network needed.

## Primary workflow

### Step 1. Search use cases — `mwg_search`

Use a **2–5 word action-oriented English query** for a **single web platform capability or UI pattern**:

- Describe the user-visible capability (`verb + UI/platform object`). Omit framework/library names (`React`, `Vue`, `Tailwind`) and app/domain nouns (product, route, component names). Split multi-feature tasks into separate searches.
- Name implied UI primitives: "confirm first" → `"confirmation modal dialog"`; "pick a date" → `"date picker input"`.
- Example: `"light dismiss dialog"`, `"responsive data table"` — not `"dialog"` (too terse), `"responsive table dark mode"` (compound — split), `"close React settings modal on outside click"` (framework noise).

Judge results by their `description` fields. On weak or empty results, rephrase **once** with the concrete component noun (`dialog`, `popover`, `table`, `form`). If no description matches after rephrasing, the topic is not covered — proceed without retrieving unrelated guides.

### Step 2. Retrieve guides — `mwg_retrieve`

Retrieve the matching id(s), **comma-separated**, including the broader discipline hub that applies (`html`, `css`, `forms`, `accessibility`, `color`, `performance`, `security`). When the tool answers with a **file path** (guides over 9.5 KB are saved to a file instead of inline text), read that file in full with your file-read tool — do not use `cat`/`head` or guess its contents.

### Step 3. Verify guidance compliance

Cross-check the implementation against the retrieved guide before concluding: applicable patterns and fallbacks are correctly applied, and the task is fully satisfied. Do not run `mwg_legacy_scan` for this — it is for detecting legacy patterns to modernize.

### Step 4. Disclose usage

When you consulted the guidance for the delivered changes, end the response with a `### Modern Web Guidance` section:

- One bullet per newly applied id (1–2 sentences, first person): the non-obvious choice or fallback it required and the pitfall it prevented, anchored by a short verbatim quote of the specific rule — never the guide's overview. Never guess ids or quotes from memory; re-run `mwg_search`/`mwg_retrieve` if needed.
- If you searched but applied nothing, write one sentence naming what you checked and why it did not apply.

## Modernizing an existing codebase — `mwg_legacy_scan`

**Only** for a broad, open-ended modernization or legacy-pattern scan where no specific feature or component is named (not when adding, updating, fixing, or auditing one feature):

1. Run `mwg_legacy_scan` with the target directory; it returns counts and a JSON report path — read the report for findings, summaries, and each rule's `keepWhen`/`dropWhen` rubric.
2. Drop false positives per the rubric (fallbacks, cross-file helpers, vendor code, lookalikes).
3. Report verified findings; note that only ~20% of the corpus has deterministic rules.
4. When modernizing: `mwg_retrieve` each finding's guide id, apply the replacement (keeping required libraries as fallbacks), then re-scan to confirm. Dropped findings and kept fallbacks still match static scans — do not edit safe code.

## Framework adaptation (React, Vue, Svelte, …)

Guides use vanilla HTML/CSS/JS; adapt them to the framework without dropping the modern feature:

- **Types**: spread/cast newly shipped HTML attributes (`{...({ popover: 'hint', commandfor: id } as any)}`, `[attr.*]`) rather than removing them or patching `@types/react`.
- **SSR & bundlers**: guard `window`/`HTMLElement`, load polyfills via dynamic `import('<pkg>')` in client effects (or set Vite `build.target: 'esnext'`).
- **DOM, IDs & CSS**: call `showModal()`/`moveBefore()` via refs on non-VDOM-managed nodes; generate per-instance ids/`anchor-name`s (`useId()`); keep `:root` and `@starting-style` top-level and unscoped.

## Browser support & fallbacks

Guides assume **Baseline Widely available** features are safe without fallbacks. In this DSH setup the effective target defaults to `limited` (embedded Chromium in DSH Desktop) unless a project `.mwgrc` in the working directory overrides it: when a retrieved guide carries a "Project Baseline Target" banner saying to **skip fallback strategies**, do not add `@supports not (...)` blocks or polyfills for those features.
