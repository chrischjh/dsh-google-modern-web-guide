# Changelog

## 0.1.0

- Initial release: three Host tools (`mwg_search`, `mwg_retrieve`, `mwg_legacy_scan`) and the `modern-web-guidance` agent skill over a vendored `modern-web-guidance` corpus.
- Offline operation with telemetry disabled (`DISABLE_TELEMETRY=1`); large guides are returned as file paths.
- Baseline policy: project `.mwgrc` (walk-up from the session working directory) wins; otherwise the plugin `baseline` setting (default `limited`) is injected from a scratch `.mwgrc`.

## 0.1.1

- Fix activation failure when the corpus is installed from the npm registry: resolve `modern-web-guidance` from the profile/install anchors and pnpm's sibling layout, not only the normal Node walk-up.
- Never touch `ctx.log` without an inject — activation errors now name the real cause instead of a masked "cannot get property \"log\" without inject".

## 0.1.2

DSH 0.3.0-rc.1 compatibility.

- Declare `inject: ['tools', 'skills', 'workingDirectory']` and read the services from the context. DSH 0.3 isolated plugin contexts, so `ctx.get('service')` returned `undefined` and the plugin registered neither tools nor skill while still reporting an active row.
- Widen `engines.dsh` to `>=0.2.2-rc.5 <0.4.0`. The old `<0.3.0` bound admitted 0.3.0-rc.1 by prerelease ordering but would have refused 0.3.0 final and every later 0.3.x release.
- Drop the `presentCall` projection from the three tool definitions: DSH 0.3's `ToolDefinition` no longer declares it.
- Verified against DSH 0.3.0-rc.1: `ctx.tools.register`, `ctx.skills.register`, `workingDirectory.ensure()` and `ToolOutputDefinition{schema,render}` are unchanged.

## 0.1.3

Upstream `modern-web-guidance` 1.0.1 → 1.0.5 (new guides: context-menu, teaser replacing soft-edge-content-fade, custom-ml-model-inference, data-parallel-computation, large-scene-rendering, skeleton, rating, element-shape).

- Add `mwg_list` tool over the upstream `list` command: `categories: true` → category slugs with counts; `category` (one or comma-separated slugs) → `{id, description}` entries; no arguments → every guide id. Matches the 1.0.4+ skill workflow for weak/empty searches.
- `mwg_search` description and the empty-result note now point to `mwg_list`.
- `mwg_legacy_scan`: read upstream 1.0.4+'s `targets` array and `scannedFileCount` (was `targetDir`); the result keeps `targetDir` as the first target and adds `scannedFileCount`.
- Skill body synced with upstream 1.0.5: `mwg_list` fallback after one rephrase, `js` added to discipline hubs, Step 3 "Verify & summarize" with a one-line attribution rule (the old `### Modern Web Guidance` per-guide disclosure section is gone upstream).
- `mwg_retrieve` description now lists `js` among discipline hubs.
