import { execFile } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, test } from "vitest";

// Intent: the one-off Vercel setup script is tested with stand-ins for Vercel, gh and the live site,
// because the real run uses the captain's kept token once.

const run = promisify(execFile);
const HOOK = "http://127.0.0.1:__PORT__/hook/SECRET-HOOK-ID";
let server: Server;

type State = { calls: string[]; linkStatus: number; project: Record<string, unknown>; domains: string[] };

async function start(state: State) {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const url = new URL(req.url!, "http://x");
      const key = `${req.method} ${url.pathname}`;
      state.calls.push(body ? `${key} ${body}` : key);
      const send = (status: number, json: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(json)); };
      const port = (server.address() as { port: number }).port;
      // Like the real hook, its address is the only credential: no token is sent.
      if (key.startsWith("POST /hook/")) return send(201, { job: { id: "j" } });
      if (key === "GET /live") return (res.writeHead(200), res.end("<h3>Unusual that week</h3>"));
      if (req.headers.authorization !== "Bearer stand-in-token") return send(403, { error: { message: "bad token" } });
      if (key === "GET /v9/projects/radisa-techpulse") return send(200, state.project);
      if (key.endsWith("/link")) return state.linkStatus === 200 ? send(200, {}) : send(state.linkStatus, { error: { message: "install the GitHub app" } });
      if (key === "PATCH /v9/projects/prj_1") return send(200, {});
      if (key === "GET /v9/projects/prj_1") {
        const hooks = state.calls.some((c) => c.startsWith("POST /v1/projects/prj_1/deploy-hooks")) ? [{ name: "daily-refresh", url: HOOK.replace("__PORT__", String(port)) }] : [];
        return send(200, { ...state.project, link: { type: "github", repo: "hackernewspipeline", deployHooks: hooks } });
      }
      if (key === "GET /v9/projects/prj_1/domains") return send(200, { domains: state.domains.map((name) => ({ name })) });
      if (key === "POST /v10/projects/prj_1/domains" || key === "POST /v1/projects/prj_1/deploy-hooks") return send(200, {});
      if (key === "GET /v6/deployments") return send(200, { deployments: [{ created: Date.now() + 1000, readyState: "READY" }] });
      send(404, { error: { message: `unexpected ${key}` } });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return (server.address() as { port: number }).port;
}

async function exec(state: State) {
  const port = await start(state);
  const dir = mkdtempSync(join(tmpdir(), "vercel-test-"));
  const gh = join(dir, "gh");
  writeFileSync(gh, `#!/bin/sh\necho "$@" > ${dir}/gh-args\ncat > ${dir}/gh-stdin\n`);
  chmodSync(gh, 0o755);
  const env = { ...process.env, VERCEL_TOKEN: "stand-in-token", VERCEL_API: `http://127.0.0.1:${port}`, GH_BIN: gh, LIVE_URL: `http://127.0.0.1:${port}/live`, POLL_MS: "10" };
  const result = await run("node", ["scripts/connect-vercel.mjs"], { env }).then((r) => ({ code: 0, ...r }), (e) => ({ code: e.code as number, stdout: e.stdout as string, stderr: e.stderr as string }));
  const read = (f: string) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : null);
  return { ...result, ghArgs: read("gh-args"), ghStdin: read("gh-stdin"), port };
}

afterEach(() => server?.close());

const fresh = (): State => ({ calls: [], linkStatus: 200, project: { id: "prj_1", link: undefined }, domains: ["techpulse.radisa.cc"] });

describe("connect-vercel", () => {
  test("connects the repository, creates the hook, keeps it as the secret and waits for a ready build", async () => {
    const state = fresh();
    const r = await exec(state);
    expect({
      code: r.code,
      settings: state.calls.find((c) => c.startsWith("PATCH")),
      link: state.calls.find((c) => c.endsWith("/link") || c.includes("/link ")),
      ghArgs: r.ghArgs?.trim(),
      ghStdin: r.ghStdin,
    }).toEqual({
      code: 0,
      settings: 'PATCH /v9/projects/prj_1 {"framework":"nextjs","rootDirectory":"web","nodeVersion":"22.x","outputDirectory":null}',
      link: 'POST /v9/projects/prj_1/link {"type":"github","repo":"radisahussein/hackernewspipeline","productionBranch":"main"}',
      ghArgs: "secret set VERCEL_DEPLOY_HOOK --repo radisahussein/hackernewspipeline",
      ghStdin: HOOK.replace("__PORT__", String(r.port)),
    });
  });

  test("never prints the hook address or the token", async () => {
    const r = await exec(fresh());
    expect(r.stdout + r.stderr).not.toMatch(/SECRET-HOOK-ID|stand-in-token/);
  });

  test("a refused connection stops before any hook or secret exists", async () => {
    const state = fresh();
    state.linkStatus = 403;
    const r = await exec(state);
    expect({ code: r.code, hook: state.calls.some((c) => c.includes("deploy-hooks")), secret: r.ghArgs, said: r.stderr.includes("install the GitHub app") })
      .toEqual({ code: 1, hook: false, secret: null, said: true });
  });
});
