import { spawnSync } from "node:child_process";
import { accessSync } from "node:fs";

export { fileURLToPath, pathToFileURL, URL, format } from "node:url";
export const version = process.versions.bun ?? "node-shim";
export const revision = "node-shim";
export const env = process.env;
export const argv = process.argv;
export const main = process.argv[1];
export const cwd = () => process.cwd();

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function which(cmd) {
  for (const dir of (process.env.PATH || "").split(":")) {
    const candidate = `${dir}/${cmd}`;
    try {
      accessSync(candidate);
      return candidate;
    } catch {}
  }
  return null;
}

export function $(strings, ...values) {
  const build = (extra = "") => {
    let command = "";
    strings.forEach((part, index) => {
      command += part;
      if (index < values.length) command += String(values[index]);
    });
    return command + extra;
  };
  const runner = (extra) => {
    const result = spawnSync("/bin/bash", ["-c", build(extra)], { encoding: "utf8", env: process.env });
    const text = () => result.stdout ?? "";
    return { exitCode: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "", text, then: (r) => Promise.resolve(text()).then(r) };
  };
  const api = runner("");
  api.quiet = () => runner("");
  api.cwd = () => api;
  api.env = () => api;
  return api;
}

export default { version, revision, env, argv, main, cwd, sleep, which, $ };
