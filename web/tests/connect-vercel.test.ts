import { execFile } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, test } from "vitest";

// The setup script runs once for real with a real Vercel token, so it is tested here against
// stand-ins for the Vercel API, the Vercel CLI, gh and the live site.

const run = promisify(execFile);
const HOOK = "http://127.0.0.1:__PORT__/hook/SECRET-HOOK-ID";
let server: Server;

type State = { calls: string[]; cliFails: string | null; linkRefused: boolean; project: Record<string, unknown>; domains: string[] };

async function start(state: State) {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const url = new URL(req.url!, "http://x");
      const key = `${req.method} ${url.pathname}`;
      state.calls.push(body ? `${key} ${body}` : key);
      const send = (status: number, json: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(json)); };
      // Like the real hook, its address is the only credential: no token is sent.
      if (key.startsWith("POST /hook/")) return send(201, { job: { id: "j" } });
      if (key === "GET /live") return (res.writeHead(200), res.end("<h3>Unusual that week</h3>"));
      if (req.headers.authorization !== "Bearer stand-in-token") return send(403, { error: { message: "bad token" } });
      if (key === "GET /v9/projects/radisa-techpulse" || key === "GET /v9/projects/prj_1") return send(200, JSON.parse(JSON.stringify(state.project).replaceAll("__PORT__", String((server.address() as { port: number }).port))));
      if (key === "POST /v9/projects/prj_1/link") return state.linkRefused ? send(400, { error: { message: "repository not reachable" } }) : send(200, {});
      if (key === "PATCH /v9/projects/prj_1") return send(200, {});
      if (key === "GET /v9/projects/prj_1/domains") return send(200, { domains: state.domains.map((name) => ({ name })) });
      if (key === "POST /v10/projects/prj_1/domains") return send(200, {});
      if (key === "GET /v7/deployments") return send(200, { deployments: [{ created: Date.now() + 1000, readyState: "READY" }] });
      send(404, { error: { message: `unexpected ${key}` } });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return (server.address() as { port: number }).port;
}

async function exec(state: State, extraEnv: Record<string, string> = {}) {
  const port = await start(state);
  const dir = mkdtempSync(join(tmpdir(), "vercel-test-"));
  const gh = join(dir, "gh");
  writeFileSync(gh, `#!/bin/sh\necho "$@" > ${dir}/gh-args\ncat > ${dir}/gh-stdin\n`);
  chmodSync(gh, 0o755);
  // Stand-in for the Vercel CLI: records its arguments and ids, prints a hook address on create.
  const vercel = join(dir, "vercel");
  writeFileSync(vercel, `#!/bin/sh
echo "$@ org=$VERCEL_ORG_ID project=$VERCEL_PROJECT_ID" >> ${dir}/vercel-args
case "$1 $2" in
  "${state.cliFails ?? "none"}") echo "Retrieving project…" >&2
    if [ -n "$LEAK" ]; then echo "failed with $VERCEL_TOKEN at ${HOOK.replace("__PORT__", String(port))}" >&2
    else echo '{"status":"error","reason":"git_error","message":"the GitHub app is not installed","hint":"install it"}'; fi
    exit 1;;
  "deploy-hooks create") echo "Created ${HOOK.replace("__PORT__", String(port))}";;
  "deploy-hooks list") echo "[]";;
esac
`);
  chmodSync(vercel, 0o755);
  const env = { ...process.env, VERCEL_TOKEN: "stand-in-token", VERCEL_API: `http://127.0.0.1:${port}`, VERCEL_CLI: vercel, GH_BIN: gh, LIVE_URL: `http://127.0.0.1:${port}/live`, POLL_MS: "10", ...extraEnv };
  const result = await run("node", ["scripts/connect-vercel.mjs"], { env }).then(
    (r) => ({ code: 0, ...r }),
    (e) => ({ code: e.code as number, stdout: e.stdout as string, stderr: e.stderr as string }),
  );
  const read = (f: string) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : null);
  return { ...result, ghArgs: read("gh-args"), ghStdin: read("gh-stdin"), cliCalls: read("vercel-args")?.trim().split("\n") ?? [], port };
}

afterEach(() => server?.close());

const fresh = (): State => ({ calls: [], cliFails: null, linkRefused: true, project: { id: "prj_1", accountId: "acct_1", link: undefined }, domains: ["techpulse.radisa.cc"] });

describe("connect-vercel", () => {
  test("connects the repository, creates the hook, keeps it as the secret and waits for a ready build", async () => {
    const state = fresh();
    const r = await exec(state);
    expect({
      code: r.code,
      settings: state.calls.find((c) => c.startsWith("PATCH")),
      cli: r.cliCalls,
      ghArgs: r.ghArgs?.trim(),
      ghStdin: r.ghStdin,
    }).toEqual({
      code: 0,
      settings: 'PATCH /v9/projects/prj_1 {"framework":"nextjs","rootDirectory":"web","nodeVersion":"22.x","outputDirectory":null}',
      cli: [
        "git connect https://github.com/radisahussein/hackernewspipeline.git --yes --non-interactive org=acct_1 project=prj_1",
        "deploy-hooks list --json --non-interactive org=acct_1 project=prj_1",
        "deploy-hooks create daily-refresh --git-branch main --non-interactive org=acct_1 project=prj_1",
      ],
      ghArgs: "secret set VERCEL_DEPLOY_HOOK --repo radisahussein/hackernewspipeline",
      ghStdin: HOOK.replace("__PORT__", String(r.port)),
    });
  });

  test("never prints the hook address or the token", async () => {
    const r = await exec(fresh());
    expect(r.stdout + r.stderr).not.toMatch(/SECRET-HOOK-ID|stand-in-token/);
  });

  test("a refused git connection stops before any hook or secret exists", async () => {
    const state = fresh();
    state.cliFails = "git connect";
    const r = await exec(state);
    expect({ code: r.code, hook: r.cliCalls.some((c) => c.startsWith("deploy-hooks")), secret: r.ghArgs, said: r.stderr.includes("GitHub app is not installed") })
      .toEqual({ code: 1, hook: false, secret: null, said: true });
  });

  test("when both git connections are refused, the message names what each one said", async () => {
    const state = fresh();
    state.cliFails = "git connect";
    const r = await exec(state);
    expect({ code: r.code, said: r.stderr.includes("git_error: the GitHub app is not installed: install it") && r.stderr.includes("HTTP 400): repository not reachable"), spinner: r.stderr.includes("Retrieving") })
      .toEqual({ code: 1, said: true, spinner: false });
  });

  test("a failing CLI that prints the token and a hook address does not get them into the output", async () => {
    const state = fresh();
    state.cliFails = "git connect";
    const r = await exec(state, { LEAK: "1" });
    expect({ code: r.code, leaked: /stand-in-token|SECRET-HOOK-ID/.test(r.stdout + r.stderr) }).toEqual({ code: 1, leaked: false });
  });

  test("when the CLI cannot connect but the REST link route can, the setup carries on to the secret", async () => {
    const state = fresh();
    state.cliFails = "git connect";
    state.linkRefused = false;
    const r = await exec(state);
    expect({ code: r.code, secret: r.ghArgs?.trim() }).toEqual({ code: 0, secret: "secret set VERCEL_DEPLOY_HOOK --repo radisahussein/hackernewspipeline" });
  });

  test("an existing hook on the project is reused, not created again", async () => {
    const state = fresh();
    state.project = { ...state.project, link: { type: "github", repo: "hackernewspipeline", deployHooks: [{ name: "daily-refresh", url: "http://127.0.0.1:__PORT__/hook/EXISTING-ID" }] } };
    const r = await exec(state);
    expect({ code: r.code, created: r.cliCalls.some((c) => c.startsWith("deploy-hooks create")), secret: r.ghStdin })
      .toEqual({ code: 0, created: false, secret: `http://127.0.0.1:${r.port}/hook/EXISTING-ID` });
  });
});
