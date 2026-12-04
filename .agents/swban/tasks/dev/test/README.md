# Source tests

Run from the Banyan repository root. Use `.\swban.cmd` on Windows or
`sh ./swban` on Linux x64 and macOS x64/ARM64. The commands below use the
[`swban` shorthand](../../../../../content/articles/docs-start/getting-started/index.zh.md#取得站点).
Run `swban base/packages/ensure` and prepare Hugo, Go and Git first.
Browser suites also need swban's Chromium and WebKit. Tests use system
temporary directories and remove their fixtures;
Hugo caches and resources stay there. They do not change site content or Git state.

## SW acceptance

Run this suite from the Banyan repository root after changing `module/assets/deploy/policy.toml` or the code that generates `sw.js`. The fixtures build the local Module, check both platforms' generated cache headers, and use Chromium to verify controlled offline navigation, cache buckets, content updates, worker activation and disable cleanup. They prepare both builds for each update scenario.

```powershell
$delivery = Get-ChildItem .agents/swban/tasks/dev/test/delivery -Filter '*.test.mjs' -File
.\swban.cmd base/node --test --test-concurrency=1 $delivery.FullName
```

## Full source tests

Run the generic Node tests, the reference-site suites and the Windows tool tests from the repository root:

```powershell
.\swban.cmd base/node --test --test-concurrency=1 ".agents/swban/tasks/**/_tests/*.test.mjs"
.\swban.cmd dev/test
powershell.exe -NoProfile -File .\.agents\swban\tasks\_shared\tools\_tests\windows\tools.ps1
```

Run the Windows tool tests with Windows PowerShell 5.1. The script compiles a native fixture and uses Bun's test runner.

| Suite | Responsibility |
| --- | --- |
| [Discovery tests](./discovery/) | Pagefind search, RSS, sitemap and LLMS coverage, language switching and localized site metadata |
| [Doctor Module tests](../../doctor/_tests/module.test.mjs) | Module/theme pairing and Hugo resolution |
| [Reference-site tests](./reference-site/) | Checkout pairing, starter installation, site overrides, archetypes, documentation links, feeds, build metadata and output budgets |
| [Delivery tests](./delivery/) | Platform output, CSP, deployment previews, service worker lifecycle, offline navigation and prefetch |
| [CLI output integrity](../../_cli/_tests/output-integrity.test.mjs) | Published files and tool bindings across checks, reports and resource sync |
| [Browser checks](../../check/browser/) | Browser engines, CSP, local serving, reports and cleanup |
| [Presentation tests](./presentation/) | Page layout, first paint, scrolling, palettes, settings-page history, icons, responsive images, image walls and home art |
| [Navigation tests](./navigation/) | Navigation state, breadcrumbs, sorting, keyboard input and incremental rebuilds |
| [Navigation fragments](./navigation/fragments.test.mjs) | Shared column loading, slow responses, source races, failure retries and visited-path offline reload |
| [Collection tests](./collections/) | Layout, sorting, overlays, directory references, multilingual URLs, aggregate ranges, feeds and preview rebuilds |

Each suite keeps its successful cases and fault fixtures. Domain suites own
argument semantics. The CLI routing suite checks help and unknown options.
Browser domain suites call task entries directly. Doctor and dispatch
are tested separately with matching, mismatched and missing source-site fixtures.
Site-specific article samples and copy stay in consumer tests.

Run the output budget check on an existing minified build:

```text
swban base/node .agents/swban/tasks/dev/test/reference-site/budget.mjs <build>  #Repository output budgets
```

JS fixtures use Hugo `js.Build` with native
asset files and source maps. Package dependencies stay inside `.agents/swban/`; the repository
root needs no npm package or Playwright installation.

The reference site's budget thresholds apply to its minified build. Installed
swban checks validate contracts and reports measure consumer output.

Browser coverage and page requirements are in the Skill's
[browser guide](../../../../../.agents/skills/swaw-banyan/references/browser-site.md).
Consumer sites keep business copy, accounts, branding and actual-path journeys
in their own tests; they reuse the Skill checks and suite runner.
