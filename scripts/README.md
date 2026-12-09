# scripts

`prepare_managed_inference.js` is the declared Windows host preparation command
used before managed production start/upgrade. It accepts retained non-secret
engine settings as JSON on stdin, validates local-only engine configuration,
starts the existing deduplicated Ollama controller and polls metadata for up to
180 seconds. Progress distinguishes engine unavailable from configured model
missing; failures stop the upgrade before inference acceptance. It requires no
host npm dependencies, never pulls/selects a model or generates text, and maps
the approved Docker host gateway to Windows loopback. Readiness means engine
metadata is responsive and the configured model is present, not preloaded.
Custom local ports are checked without launching the standard-port controller.
`FRACTO_OLLAMA_ENABLED=false` disables automatic bootstrap but still checks the
configured engine. The managed controller separately verifies Docker connectivity
and actual inference. Tests use injected transport/time without starting Ollama.

AI-owned knowledge-bundle build executable. It validates shared contracts through `@fracto/sdk`, consumes UI-published reference inputs and writes AI-owned generated bundles. The root orchestrates the declared UI validation prerequisite and this command.

`plan_construction.js` is the declared local machine caller for the proposal-only
[construction API](../construction/README.md). Supply `--input request.json` or
`--smoke`; `--summary` limits output to status/counts. It reads the existing local
credential, never prints it, and never saves/applies plans or changes models.

`evaluate_construction.js` is the declared construction evaluator. Default mode
runs eight offline scripted builds and six fault cases. `--catalog` adds bounded
read-only asset searches; `--live` adds configured-model proposals with baseline
and calibration gates. `--write` saves separate offline, catalog or live reports
under ignored runtime storage; `--summary` limits stdout. No component/catalog/
preference records are changed. See construction/EVALUATION.md for results and
remaining acceptance blockers.

`--live --grass-strip --write --summary` evaluates the reviewed dense strip from
its original natural-language requirement and writes a separate
`runtime/construction-evaluation-grass-strip.json`. It checks footprint coverage,
edge/interior density, bounds, exact materials and proposal hashes without saving
a component. It cannot be combined with other single-build selectors.

Add `--plain-floor` to `--live` to rerun only the baseline. It writes
`construction-evaluation-plain-floor.json` separately, including bounded planner
phase timings, and leaves the original full evaluation report intact.

`--live --wooded-path` runs the baseline followed by the wooded-path case with
the named `dry_dirt` ground material. It requires all four calibrated catalog
roles and additionally checks that the actual floor reference is `dry-dirt`.
`--write` uses `construction-evaluation-wooded-path.json`, including the generated
preview document for inspection (no component is saved/applied). This mode does
not run unrelated memory or garden cases. It cannot be combined with
`--plain-floor`. Material gaps and scene criteria are retained on failure.
