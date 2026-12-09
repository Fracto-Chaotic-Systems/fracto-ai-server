import assert from "node:assert/strict";
import test from "node:test";
import { prepare_managed_inference } from "../scripts/prepare_managed_inference.js";

const environment = {
  FRACTO_AI_MODEL: "configured:latest",
  FRACTO_OLLAMA_URL: "http://host.docker.internal:11434",
  FRACTO_OLLAMA_ALLOW_HOST_GATEWAY: "true",
};
function fixture() {
  let clock = 0,
    attempt = 0;
  const calls = [],
    output = [];
  const options = {
    now: () => clock,
    wait: async (ms) => {
      clock += ms;
      attempt++;
    },
    timeout_ms: 6000,
    start: () => {
      calls.push("start");
      return true;
    },
    log: (line) => output.push(line),
    fetch_impl: async (url, options) => {
      calls.push(url);
      assert.equal(options.redirect, "error");
      if (attempt === 0) throw Error("private transport failure");
      return new Response(
        JSON.stringify(
          url.endsWith("/api/version")
            ? { version: "0.40.14" }
            : url.endsWith("/api/tags")
              ? {
                  models: [
                    {
                      name: attempt > 1 ? "configured:latest" : "other:latest",
                    },
                  ],
                }
              : { models: [] },
        ),
        { headers: { "Content-Type": "application/json" } },
      );
    },
  };
  return { calls, output, options };
}

test("starts Ollama, waits through unavailable and missing-model states, and uses the host gateway mapping", async () => {
  const f = fixture();
  assert.equal(await prepare_managed_inference(environment, f.options), 0);
  assert.equal(f.calls[0], "start");
  assert.ok(f.calls.includes("http://127.0.0.1:11434/api/tags"));
  assert.match(f.output.join("\n"), /configured model are ready/);
  assert.doesNotMatch(f.output.join("\n"), /private transport failure/);
});

test("missing model and unavailable engine stop with specific bounded readiness errors", async () => {
  for (const missing of [true, false]) {
    const f = fixture();
    if (missing)
      f.options.fetch_impl = async (url) =>
        new Response(
          JSON.stringify(
            url.endsWith("/api/version")
              ? { version: "0.40.14" }
              : { models: [] },
          ),
        );
    else
      f.options.fetch_impl = async () => {
        throw Error("secret-error");
      };
    await assert.rejects(
      prepare_managed_inference(environment, f.options),
      missing ? /MODEL_MISSING_TIMEOUT/ : /ENGINE_UNAVAILABLE_TIMEOUT/,
    );
    assert.doesNotMatch(f.output.join("\n"), /secret-error/);
  }
});

test("invalid model, engine or URL fails before starting anything", async () => {
  for (const extra of [
    { FRACTO_AI_MODEL: "" },
    { FRACTO_AI_MODEL: "bad:cloud" },
    { FRACTO_AI_ENGINE: "vllm" },
    { FRACTO_OLLAMA_URL: "http://example.com:11434" },
    { FRACTO_OLLAMA_ALLOW_HOST_GATEWAY: "false" },
  ]) {
    await assert.rejects(
      prepare_managed_inference(
        { ...environment, ...extra },
        { start: () => assert.fail("Must validate configuration first") },
      ),
      /MANAGED_INFERENCE_/,
    );
  }
});

test("bootstrap failure prevents polling and custom engine ports are not replaced", async () => {
  await assert.rejects(
    prepare_managed_inference(environment, { start: () => false }),
    /OLLAMA_START_FAILED/,
  );
  const f = fixture();
  await prepare_managed_inference(
    { ...environment, FRACTO_OLLAMA_URL: "http://localhost:12345" },
    {
      ...f.options,
      start: () => assert.fail("Do not start a different engine"),
    },
  );
  assert.ok(f.calls.includes("http://localhost:12345/api/tags"));
});
