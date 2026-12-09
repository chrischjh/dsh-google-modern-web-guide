# Changelog

## 0.1.0

- Initial release: three Host tools (`mwg_search`, `mwg_retrieve`, `mwg_legacy_scan`) and the `modern-web-guidance` agent skill over a vendored `modern-web-guidance` corpus.
- Offline operation with telemetry disabled (`DISABLE_TELEMETRY=1`); large guides are returned as file paths.
- Baseline policy: project `.mwgrc` (walk-up from the session working directory) wins; otherwise the plugin `baseline` setting (default `limited`) is injected from a scratch `.mwgrc`.

## 0.1.1

- Fix activation failure when the corpus is installed from the npm registry: resolve `modern-web-guidance` from the profile/install anchors and pnpm's sibling layout, not only the normal Node walk-up.
- Never touch `ctx.log` without an inject — activation errors now name the real cause instead of a masked "cannot get property \"log\" without inject".
