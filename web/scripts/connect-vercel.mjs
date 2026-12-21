// One-off setup: point the Vercel project radisa-techpulse at this repository's web/ folder,
// create the daily build hook, keep it as the GitHub secret VERCEL_DEPLOY_HOOK and check
// that a build started from the hook serves the site on its domain.
// Needs VERCEL_TOKEN and a signed-in gh that may write this repository's secrets.
// Safe to run again: each step first looks at what is already there.
//
// Vercel's REST reference documents the project, domain and deployment routes used here but
// not deploy hooks, so those go through the Vercel CLI. Git linking tries the CLI first and
// falls back to the REST link route, which is what worked on the live project.
// VERCEL_API, VERCEL_CLI, GH_BIN, LIVE_URL and POLL_MS exist for the tests, which use stand-ins.
import { execFileSync } from "node:child_process";

const API = process.env.VERCEL_API ?? "https://api.vercel.com";
const CLI = (process.env.VERCEL_CLI ?? "npx --yes vercel@69.5.1").split(" ");
const GH = process.env.GH_BIN ?? "gh";
const PROJECT = "radisa-techpulse";
const REPO = "radisahussein/hackernewspipeline";
const DOMAIN = "techpulse.radisa.cc";
const HOOK_NAME = "daily-refresh";
const HOOK_URL = /https:\/\/api\.vercel\.com\/v1\/integrations\/deploy\/[\w/-]+|http:\/\/127\.0\.0\.1:\d+\/hook\/[\w-]+/;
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
  return { ok: response.ok, status: response.status, json: text ? JSON.parse(text) : {} };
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

async function step(what, method, path, body) {
  const r = await call(method, path, { body, team });
  if (!r.ok) fail(`${what} was refused (HTTP ${r.status}: ${r.json.error?.message ?? "no message"}); nothing after it was changed`);
  console.log(`Done: ${what}`);
  return r.json;
}

/** What the CLI said when it failed, without the token or any build hook address. When it answers in JSON only its reason, message and hint are kept, which drops the spinner line. */
function cliComplaint(e) {
  const text = `${e.stdout ?? ""}\n${e.stderr ?? ""}`;
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  let said = text;
  try {
    const parsed = JSON.parse(json);
    said = [parsed.reason, parsed.message, parsed.hint].filter(Boolean).join(": ");
  } catch {}
  return said.replaceAll(token, "***").replace(new RegExp(HOOK_URL, "g"), "<hook>").replace(/\s+/g, " ").trim().slice(0, 600);
}

/** Run the Vercel CLI against the project. Its output may hold the hook address, so it is returned, never printed. */
function tryCli(args) {
  const env = { ...process.env, VERCEL_ORG_ID: team ?? project.accountId, VERCEL_PROJECT_ID: id };
  try {
    const out = execFileSync(CLI[0], [...CLI.slice(1), ...args, "--non-interactive"], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { out };
  } catch (e) {
    return { complaint: cliComplaint(e) };
  }
}

function cli(args) {
  const r = tryCli(args);
  return r.complaint === undefined ? r.out : fail(`the Vercel CLI (${args.slice(0, 2).join(" ")}) failed: ${r.complaint}`);
}

// The CLI's git connect can fail where the REST link route works, so that route is the second try.
async function connectRepository() {
  if (project.link?.type === "github" && project.link?.repo === REPO.split("/")[1]) return console.log("Already connected to the repository");
  const viaCli = tryCli(["git", "connect", `https://github.com/${REPO}.git`, "--yes"]);
  if (viaCli.complaint === undefined) return console.log(`Done: connect ${REPO}, production branch main`);
  const r = await call("POST", `/v9/projects/${id}/link`, { body: { type: "github", repo: REPO }, team });
  if (!r.ok) fail(`connecting ${REPO} failed. CLI: ${viaCli.complaint}. REST (HTTP ${r.status}): ${r.json.error?.message ?? "no message"}`);
  console.log(`Done: connect ${REPO} through the REST link route`);
}

async function ensureDomain() {
  const domains = (await call("GET", `/v9/projects/${id}/domains`, { team })).json.domains ?? [];
  if (domains.some((d) => d.name === DOMAIN)) console.log(`${DOMAIN} is already on the project`);
  else await step(`add ${DOMAIN}`, "POST", `/v10/projects/${id}/domains`, { name: DOMAIN });
}

/** The address of the entry named HOOK_NAME anywhere in a JSON value. */
function hookIn(node) {
  if (node && typeof node === "object") {
    if (node.name === HOOK_NAME) return JSON.stringify(node).match(HOOK_URL)?.[0];
    return Object.values(node).map(hookIn).find(Boolean);
  }
}

/** The hook's address, from the project record or the CLI's JSON list. */
async function existingHook() {
  const record = (await call("GET", `/v9/projects/${id}`, { team })).json;
  return hookIn(record.link) ?? hookIn(JSON.parse(cli(["deploy-hooks", "list", "--json"]) || "[]"));
}

async function ensureHook() {
  let url = await existingHook();
  if (!url) {
    url = cli(["deploy-hooks", "create", HOOK_NAME, "--git-branch", "main"]).match(HOOK_URL)?.[0] ?? (await existingHook());
    console.log(`Done: create the ${HOOK_NAME} build hook for main`);
  }
  if (!url) fail("Vercel did not return the build hook's address");
  return url;
}

// The address is the secret: it goes to gh on stdin, never into output or an argument list.
function keepSecret(url) {
  execFileSync(GH, ["secret", "set", "VERCEL_DEPLOY_HOOK", "--repo", REPO], { input: url, stdio: ["pipe", "inherit", "inherit"] });
  console.log("Done: stored the hook as the GitHub secret VERCEL_DEPLOY_HOOK");
}

async function waitForBuild(url) {
  const started = Date.now();
  const trigger = await fetch(url, { method: "POST" });
  if (!trigger.ok) fail(`the build hook answered HTTP ${trigger.status}`);
  console.log("Build requested through the hook");
  let state = "";
  while (!["READY", "ERROR", "CANCELED"].includes(state)) {
    if (Date.now() - started > BUILD_TIMEOUT_MS) fail("the build did not finish in 20 minutes");
    await new Promise((r) => setTimeout(r, POLL_MS));
    const latest = (await call("GET", `/v7/deployments?projectId=${id}&limit=1&target=production`, { team })).json.deployments?.[0];
    if (latest && latest.created >= started - 60000) state = latest.readyState ?? latest.state ?? "";
  }
  if (state !== "READY") fail(`the build ended as ${state}; read its log on Vercel`);
  console.log("Build is ready");
}

async function checkLive() {
  const page = await (await fetch(LIVE_URL)).text();
  if (!page.includes("Unusual that week")) fail(`${LIVE_URL} does not serve the new site yet`);
  console.log(`Live: ${LIVE_URL} serves the new site`);
}

await connectRepository();
await step("set framework, root folder web and Node 22", "PATCH", `/v9/projects/${id}`, {
  framework: "nextjs", rootDirectory: "web", nodeVersion: "22.x", outputDirectory: null,
});
await ensureDomain();
const hookUrl = await ensureHook();
keepSecret(hookUrl);
await waitForBuild(hookUrl);
await checkLive();
