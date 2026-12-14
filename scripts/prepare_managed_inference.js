import fs from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { start_windows_ollama } from "../ollama_windows.js";

const fail = (code) => {
  throw Error(code);
};

// Host-only preparation deliberately uses Node built-ins: no host npm install.
export async function prepare_managed_inference(
  environment,
  {
    start = start_windows_ollama,
    fetch_impl = fetch,
    now = () => performance.now(),
    wait = sleep,
    timeout_ms = 180000,
    log = console.log,
  } = {},
) {
  const policy = environment.FRACTO_AI_INFERENCE_POLICY || "required";
  if (policy === "disabled") return 0;
  const engine = environment.FRACTO_AI_ENGINE || "ollama";
  if (engine !== "ollama") fail("MANAGED_INFERENCE_ENGINE_UNSUPPORTED");
  const model = environment.FRACTO_AI_MODEL;
  if (
    typeof model !== "string" ||
    model.length > 160 ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*(?::[a-zA-Z0-9._-]+)?$/.test(model) ||
    /(?:-cloud|:cloud)$/i.test(model)
  )
    fail("MANAGED_INFERENCE_MODEL_NOT_CONFIGURED");
  const normalized = model.includes(":") ? model : model + ":latest";
  let url;
  try {
    url = new URL(environment.FRACTO_OLLAMA_URL || "http://127.0.0.1:11434");
  } catch {
    fail("MANAGED_INFERENCE_INVALID_ENGINE_URL");
  }
  if (
    url.protocol !== "http:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    ![
      "localhost",
      "127.0.0.1",
      "[::1]",
      ...(environment.FRACTO_OLLAMA_ALLOW_HOST_GATEWAY === "true"
        ? ["host.docker.internal"]
        : []),
    ].includes(url.hostname)
  )
    fail("MANAGED_INFERENCE_INVALID_ENGINE_URL");
  // The retained Docker gateway refers to this Windows host, not host DNS.
  if (url.hostname === "host.docker.internal") url.hostname = "127.0.0.1";
  if (url.port === "11434") {
    log("Managed inference: starting Windows-local Ollama");
    if (
      process.env.FRACTO_OLLAMA_ENABLED !== "false" &&
      !start({
        environment: { ...process.env, FRACTO_AI_ENGINE: engine, FRACTO_AI_INFERENCE_POLICY: policy },
        on_error: () =>
          log(
            "Managed inference: Ollama bootstrap unavailable; waiting for the configured engine",
          ),
      })
    )
      fail("MANAGED_INFERENCE_OLLAMA_START_FAILED");
  }
  if (policy === "optional") {
    log("Managed inference: continuing without waiting for model readiness");
    return 0;
  }
  const deadline = now() + timeout_ms;
  let state = "ENGINE_UNAVAILABLE";
  let next_progress = 0;
  while (now() < deadline) {
    const signal = AbortSignal.timeout(
      Math.max(1, Math.min(3000, Math.ceil(deadline - now()))),
    );
    const json = async (route) => {
      const response = await fetch_impl(url.origin + route, {
        signal,
        redirect: "error",
      });
      if (!response.ok) throw Error("ENGINE_UNAVAILABLE");
      const reader = response.body.getReader();
      const chunks = [];
      let bytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > 2 * 1024 * 1024) {
            await reader.cancel();
            throw Error("PROTOCOL_ERROR");
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      return JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
      );
    };
    try {
      const [release, tags, loaded] = await Promise.all([
        json("/api/version"),
        json("/api/tags"),
        json("/api/ps"),
      ]);
      if (
        !/^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/.test(release.version || "") ||
        !Array.isArray(tags.models) ||
        !Array.isArray(loaded.models) ||
        tags.models.length > 1024 ||
        loaded.models.length > 1024
      )
        throw Error("PROTOCOL_ERROR");
      if (
        tags.models.some(
          (entry) =>
            (entry.name?.includes(":")
              ? entry.name
              : entry.name + ":latest") === normalized,
        )
      ) {
        log("Managed inference: engine and configured model are ready");
        return 0;
      }
      state = "MODEL_MISSING";
    } catch {
      state = "ENGINE_UNAVAILABLE";
    }
    if (now() >= next_progress) {
      log(`Managed inference: waiting (${state})`);
      next_progress = now() + 15000;
    }
    await wait(Math.max(0, Math.min(2000, deadline - now())));
  }
  fail(
    `MANAGED_INFERENCE_${state}_TIMEOUT: ${state === "MODEL_MISSING" ? "Install the configured model in the Windows Ollama store, then retry" : "Check Windows Ollama startup and its local runtime logs, then retry"}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  try {
    const input = fs.readFileSync(0, "utf8");
    if (input.length > 4096) fail("MANAGED_INFERENCE_INVALID_INPUT");
    const environment = JSON.parse(input);
    if (
      !environment ||
      typeof environment !== "object" ||
      Array.isArray(environment) ||
      Object.values(environment).some((value) => typeof value !== "string")
    )
      fail("MANAGED_INFERENCE_INVALID_INPUT");
    process.exitCode = await prepare_managed_inference(environment);
  } catch (error) {
    console.error(
      error.message.startsWith("MANAGED_INFERENCE_")
        ? error.message
        : "MANAGED_INFERENCE_PREPARATION_FAILED",
    );
    process.exitCode = 1;
  }
}
