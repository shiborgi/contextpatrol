import { existsSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { z } from "zod";
import { docsEndpoint } from "../apps/mcp/grounded.ts";
import { repositoryName } from "../contract/contextpatrol/protocol.ts";

const name = "patrol-contextpatrol";
const label = "org.patrolworks.contextpatrol";
const root = resolve(import.meta.dir, "..");
const configSchema = z.strictObject({
  port: z.int().min(1).max(65535),
  mirrors: z.string().refine(isAbsolute),
  tokenFile: z.string().refine(isAbsolute),
  repositories: z.array(repositoryName).min(1),
  docsUrl: z.string().optional(),
});
const [command, configFile] = process.argv.slice(2);
if (!command || !configFile)
  throw new Error("Expected upgrade, start, stop or verify and the config path");
const config = configSchema.parse(JSON.parse(readFileSync(configFile, "utf8")));

async function run(args: string[], allowFailure = false): Promise<string> {
  const child = Bun.spawn(["container", ...args], {
    cwd: root,
    stdout: "pipe",
    stderr: "ignore",
  });
  const [out, code] = await Promise.all([
    new Response(child.stdout).text(),
    child.exited,
  ]);
  if (code !== 0 && !allowFailure) throw new Error(`container ${args[0]} failed`);
  return code === 0 ? out : "";
}

async function installed() {
  const output = await run(["inspect", name], true);
  if (!output) return null;
  const [found] = JSON.parse(output) as {
    configuration: { labels?: Record<string, string> };
    status: { state?: string };
  }[];
  if (found?.configuration.labels?.[label] !== "true")
    throw new Error("Container name already in use");
  return found;
}

async function stop() {
  if (!(await installed())) return;
  await run(["stop", name], true);
  await run(["rm", name]);
}

async function verify() {
  for (let attempt = 0; attempt < 15; attempt++) {
    const healthy = await fetch(`http://127.0.0.1:${config.port}/health`, {
      signal: AbortSignal.timeout(500),
    }).then(
      (response) => response.ok,
      () => false,
    );
    if (healthy) return;
    await Bun.sleep(500);
  }
  throw new Error("ContextPatrol health check failed");
}

async function start(build: boolean) {
  const secret = statSync(config.tokenFile);
  if (secret.mode & 0o077 || !secret.isFile())
    throw new Error("ContextPatrol token file must be private");
  if (!existsSync(config.mirrors) || !statSync(config.mirrors).isDirectory())
    throw new Error("ContextPatrol mirror directory missing");
  const git = Bun.spawnSync(["git", "-C", root, "rev-parse", "--short=12", "HEAD"]);
  if (git.exitCode !== 0) throw new Error("ContextPatrol release SHA missing");
  const image = `${name}:${git.stdout.toString().trim()}`;
  const current = await installed();
  if (
    !build &&
    current?.configuration.labels?.[`${label}.image`] === image &&
    current.status?.state === "running"
  ) {
    await verify();
    return;
  }
  if (build) await run(["build", "-t", image, "."]);
  await stop();
  await run([
    "run",
    "-d",
    "--name",
    name,
    "--label",
    `${label}=true`,
    "--label",
    `${label}.image=${image}`,
    "--cpus",
    "1",
    "--memory",
    "512M",
    "-p",
    `127.0.0.1:${config.port}:8080`,
    "-v",
    `${config.mirrors}:/mirrors:ro`,
    "-v",
    `${config.tokenFile}:/run/context-token:ro`,
    "-e",
    "CONTEXTPATROL_TOKEN_FILE=/run/context-token",
    "-e",
    "CONTEXTPATROL_MIRRORS=/mirrors",
    "-e",
    "CONTEXTPATROL_PORT=8080",
    "-e",
    `CONTEXTPATROL_REPOSITORIES=${config.repositories.join(",")}`,
    ...(config.docsUrl === undefined
      ? []
      : ["-e", `CONTEXTPATROL_DOCS_URL=${docsEndpoint(config.docsUrl)}`]),
    image,
  ]);
  await verify();
}

switch (command) {
  case "upgrade":
    await start(true);
    break;
  case "start":
    await start(false);
    break;
  case "stop":
    await stop();
    break;
  case "verify":
    await verify();
    break;
  default:
    throw new Error("Unknown ContextPatrol deployment command");
}
