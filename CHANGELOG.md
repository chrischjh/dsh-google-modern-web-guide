# Changelog

## 0.1.0

- Initial release: three Host tools (`mwg_search`, `mwg_retrieve`, `mwg_legacy_scan`) and the `modern-web-guidance` agent skill over a vendored `modern-web-guidance` corpus.
- Offline operation with telemetry disabled (`DISABLE_TELEMETRY=1`); large guides are returned as file paths.
- Baseline policy: project `.mwgrc` (walk-up from the session working directory) wins; otherwise the plugin `baseline` setting (default `limited`) is injected from a scratch `.mwgrc`.
