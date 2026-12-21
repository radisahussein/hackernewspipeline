// One-off setup: point the Vercel project radisa-techpulse at this repository's web/ folder,
// create the daily build hook, keep the hook as the GitHub secret VERCEL_DEPLOY_HOOK and
// check that a build started from the hook serves the site on its domain.
// Needs VERCEL_TOKEN and a signed-in gh that may write this repository's secrets.
// Safe to run again: every step first looks at what is already there.
// VERCEL_API, GH_BIN, LIVE_URL and POLL_MS exist for the tests, which use stand-ins.
import { execFileSync } from "node:child_process";

const API = process.env.VERCEL_API ?? "https://api.vercel.com";
const GH = process.env.GH_BIN ?? "gh";
const PROJECT = "radisa-techpulse";
const REPO = "radisahussein/hackernewspipeline";
const DOMAIN = "techpulse.radisa.cc";
const HOOK_NAME = "daily-refresh";
const LIVE_URL = process.env.LIVE_URL ?? `https://${DOMAIN}/`;
const POLL_MS = Number(process.env.POLL_MS ?? 10000);
const BUILD_TIMEOUT_MS = 20 * 60 * 1000;
const token = process.env.VERCEL_TOKEN;

function fail(message) {
  console.error(`Stopped: ${message}`);
  process.exit(1);
}
if (!token) fail("VERCEL_TOKEN is not set");

async function call(method, path, { body, team } = {}) {
  const url = new URL(path, API);
  if (team) url.searchParams.set("teamId", team);
  const response = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const json = text ? JSON.parse(text) : {};
  return { ok: response.ok, status: response.status, json };
}

async function findProject() {
  const own = await call("GET", `/v9/projects/${PROJECT}`);
  if (own.ok) return { project: own.json, team: undefined };
  const teams = await call("GET", "/v2/teams");
  for (const t of teams.json.teams ?? []) {
    const found = await call("GET", `/v9/projects/${PROJECT}`, { team: t.id });
    if (found.ok) return { project: found.json, team: t.id };
  }
  return fail(`the token cannot see a project named ${PROJECT} (HTTP ${own.status})`);
}

const { project, team } = await findProject();
const id = project.id;
const step = async (what, method, path, body) => {
  const r = await call(method, path, { body, team });
  if (!r.ok) fail(`${what} was refused (HTTP ${r.status}: ${r.json.error?.message ?? "no message"}); nothing after it was changed`);
  console.log(`Done: ${what}`);
  return r.json;
};

if (project.link?.repo === REPO.split("/")[1] && project.link?.type === "github") {
  console.log("Already connected to the repository");
} else {
  await step(`connect ${REPO}, production branch main`, "POST", `/v9/projects/${id}/link`, {
    type: "github", repo: REPO, productionBranch: "main",
  });
}

await step("set framework, root folder web and Node 22", "PATCH", `/v9/projects/${id}`, {
  framework: "nextjs", rootDirectory: "web", nodeVersion: "22.x", outputDirectory: null,
});

const domains = (await call("GET", `/v9/projects/${id}/domains`, { team })).json.domains ?? [];
if (domains.some((d) => d.name === DOMAIN)) console.log(`${DOMAIN} is already on the project`);
else await step(`add ${DOMAIN}`, "POST", `/v10/projects/${id}/domains`, { name: DOMAIN });

const hookOf = (p) => p.link?.deployHooks?.find((h) => h.name === HOOK_NAME);
let hook = hookOf((await call("GET", `/v9/projects/${id}`, { team })).json);
if (!hook) {
  await step(`create the ${HOOK_NAME} build hook for main`, "POST", `/v1/projects/${id}/deploy-hooks`, { name: HOOK_NAME, ref: "main" });
  hook = hookOf((await call("GET", `/v9/projects/${id}`, { team })).json);
}
if (!hook?.url) fail("Vercel did not return the build hook's address");

// The address is the secret: it goes to gh on stdin, never into output or an argument list.
execFileSync(GH, ["secret", "set", "VERCEL_DEPLOY_HOOK", "--repo", REPO], { input: hook.url, stdio: ["pipe", "inherit", "inherit"] });
console.log("Done: stored the hook as the GitHub secret VERCEL_DEPLOY_HOOK");

const started = Date.now();
const trigger = await fetch(hook.url, { method: "POST" });
if (!trigger.ok) fail(`the build hook answered HTTP ${trigger.status}`);
console.log("Build requested through the hook");
let state = "";
while (!["READY", "ERROR", "CANCELED"].includes(state)) {
  if (Date.now() - started > BUILD_TIMEOUT_MS) fail("the build did not finish in 20 minutes");
  await new Promise((r) => setTimeout(r, POLL_MS));
  const latest = (await call("GET", `/v6/deployments?projectId=${id}&limit=1&target=production`, { team })).json.deployments?.[0];
  if (latest && latest.created >= started - 60000) state = latest.readyState ?? latest.state ?? "";
}
if (state !== "READY") fail(`the build ended as ${state}; read its log on Vercel`);
console.log("Build is ready");

const page = await (await fetch(LIVE_URL)).text();
if (!page.includes("Unusual that week")) fail(`${LIVE_URL} does not serve the new site yet`);
console.log(`Live: ${LIVE_URL} serves the new site`);
