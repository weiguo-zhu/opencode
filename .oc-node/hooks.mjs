// OpenCode-on-Node: resolution hooks.
import { fileURLToPath, pathToFileURL } from "node:url";
import { statSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const TS_EXT = /\.(ts|tsx|mts|cts)$/;
const TEXT_EXT = new Set([".txt", ".sql", ".md", ".html", ".graphql", ".gql", ".toml", ".csv"]);
const ASSET_EXT = new Set([
  ".mp3", ".aac", ".wav", ".ogg", ".opus", ".flac",
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svg",
  ".ttf", ".otf", ".woff", ".woff2", ".eot",
  ".zip", ".gz", ".tgz", ".pdf",
]);

export async function load(url, ctx, next) {
  if (url.startsWith("file:")) {
    const file0 = fileURLToPath(url);
    const ext0 = path.extname(file0).toLowerCase();
    if (ext0 === ".wasm") {
      return {
        format: "module",
        source: `const __p = ${JSON.stringify(file0)};\nexport default __p;\nexport const path = __p;\n`,
        shortCircuit: true,
      };
    }
    if (TEXT_EXT.has(ext0)) {
      const text = readFileSync(file0, "utf8");
      return {
        format: "module",
        source: `const __text = ${JSON.stringify(text)};\nexport default __text;\n`,
        shortCircuit: true,
      };
    }
    if (ASSET_EXT.has(ext0)) {
      return {
        format: "module",
        source: `const __p = ${JSON.stringify(file0)};\nexport default __p;\n`,
        shortCircuit: true,
      };
    }
  }
  if (url.startsWith("file:")) {
    const file = fileURLToPath(url);
    const isTs = TS_EXT.test(file);
    const isJsx = !file.includes("/node_modules/") && /\.jsx$/.test(file);
    if (isTs || isJsx) {
      const src = readFileSync(file, "utf8");
      const out = await transformSolidSourceCached(src, file);
      return { format: "module", source: out, shortCircuit: true };
    }
  }
  return next(url, ctx);
}

const EXTS = [".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs", ".json"];
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let babelCoreModule;
let solidPresetModule;
async function transformSolidSourceCached(code, filename) {
  const out = ts.transpileModule(code, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.Preserve,
      esModuleInterop: true,
      allowImportingTsExtensions: true,
      isolatedModules: true,
      experimentalDecorators: true,
      useDefineForClassFields: true,
    },
  }).outputText;
  if (!/\.(tsx|jsx)$/.test(filename)) return out;
  babelCoreModule ??= await import("@babel/core");
  solidPresetModule ??= await import("babel-preset-solid");
  const solid = solidPresetModule.default ?? solidPresetModule;
  const res = await babelCoreModule.transformAsync(out, {
    filename,
    configFile: false,
    babelrc: false,
    presets: [[solid, { moduleName: "@opentui/solid", generate: "universal" }]],
  });
  return res?.code ?? out;
}

function isFile(p) {
  try { return statSync(p).isFile(); } catch { return false; }
}
function isDir(p) {
  try { return statSync(p).isDirectory(); } catch { return false; }
}

function findPkgDir(fromDir, pkg) {
  for (let d = fromDir; ; d = path.dirname(d)) {
    const c = path.join(d, "node_modules", pkg);
    if (isDir(c)) return c;
    if (path.dirname(d) === d) return null;
  }
}

function tryResolve(base) {
  if (isFile(base)) return base;
  for (const e of EXTS) if (isFile(base + e)) return base + e;
  // TS-ESM: ./x.js actually authored as ./x.ts
  if (/\.(m|c)?js$/.test(base)) {
    const b = base.replace(/\.(m|c)?js$/, ".ts");
    if (isFile(b)) return b;
  }
  for (const e of EXTS) {
    const p = path.join(base, "index" + e);
    if (isFile(p)) return p;
  }
  return null;
}

function pkgRootOf(dir) {
  for (let d = dir; ; d = path.dirname(d)) {
    if (isFile(path.join(d, "package.json"))) return d;
    if (path.dirname(d) === d) return null;
  }
}

export async function resolve(spec, ctx, next) {
  if (typeof spec === "string" && spec.startsWith("bun:")) {
    const name = spec.slice(4).split("/")[0];
    const shim = path.join(path.dirname(fileURLToPath(import.meta.url)), "bun-shims", `${name}.mjs`);
    if (isFile(shim)) return { url: pathToFileURL(shim).href, shortCircuit: true };
    throw new Error(`BUN_SCHEME spec=${spec} from=${ctx.parentURL} (no shim)`);
  }
  // bare "bun" virtual module
  if (spec === "bun") {
    const shim = path.join(path.dirname(fileURLToPath(import.meta.url)), "bun-shims", "bun-module.mjs");
    if (isFile(shim)) return { url: pathToFileURL(shim).href, shortCircuit: true };
    throw new Error(`BUN_MODULE from=${ctx.parentURL} (no shim)`);
  }
  // Bun-only runtime plugin support entrypoints: no-op on Node.
  if (spec === "@opentui/solid/runtime-plugin-support/configure") {
    const shim = path.join(path.dirname(fileURLToPath(import.meta.url)), "bun-shims", "opentui-solid-configure.mjs");
    return { url: pathToFileURL(shim).href, shortCircuit: true };
  }
  // Node's "node" export condition resolves solid-js to dist/server.js, while
  // @opentui/solid imports dist/solid.js. Force the client build so both share
  // one Solid instance (contexts/reactivity otherwise split in two).
  if (spec === "solid-js") {
    return { url: pathToFileURL(path.join(REPO, "node_modules/solid-js/dist/solid.js")).href, shortCircuit: true };
  }
  if (spec === "solid-js/store") {
    return { url: pathToFileURL(path.join(REPO, "node_modules/solid-js/store/dist/store.js")).href, shortCircuit: true };
  }
  if (spec === "solid-js/web") {
    return { url: pathToFileURL(path.join(REPO, "node_modules/solid-js/web/dist/web.js")).href, shortCircuit: true };
  }
  if (spec === "solid-js/universal") {
    return { url: pathToFileURL(path.join(REPO, "node_modules/solid-js/universal/dist/universal.js")).href, shortCircuit: true };
  }
  // 1. relative / absolute paths (extensionless), including "." and "..".
  if (ctx.parentURL) {
    let base = null;
    if (spec === ".") base = fileURLToPath(new URL("./", ctx.parentURL));
    else if (spec === "..") base = fileURLToPath(new URL("../", ctx.parentURL));
    else if (spec.startsWith("/")) base = spec;
    else if (spec.startsWith("./") || spec.startsWith("../"))
      base = fileURLToPath(new URL(spec, ctx.parentURL));
    if (base !== null) {
      const r = tryResolve(base);
      if (r) return { url: pathToFileURL(r).href, shortCircuit: true };
    }
  }

  // 2. tsconfig-style aliases: @/* and @test/*
  if (spec.startsWith("@/") || spec.startsWith("@test/")) {
    const parentDir = ctx.parentURL ? path.dirname(fileURLToPath(ctx.parentURL)) : process.cwd();
    const root = pkgRootOf(parentDir);
    if (root) {
      const sub = spec.startsWith("@/") ? spec.slice(2) : "test/" + spec.slice(6);
      const r = tryResolve(path.join(root, "src", sub)) || tryResolve(path.join(root, sub));
      if (r) return { url: pathToFileURL(r).href, shortCircuit: true };
    }
  }

  let res;
  try {
    res = await next(spec, ctx);
  } catch (e) {
    // 3. bare workspace subpath fallback: @opencode-ai/<pkg>/<sub>
    const m = spec.match(/^@opencode-ai\/([^/]+)\/(.+)$/);
    if (m) {
      const dir =
        m[1] === "sdk" ? "packages/sdk/js" : m[1] === "tui" ? "packages/tui" : `packages/${m[1]}`;
      const r = tryResolve(path.join(REPO, dir, "src", m[2]));
      if (r) return { url: pathToFileURL(r).href, shortCircuit: true };
    }
    // 3b. generic bare subpath with missing extension / unexported subpath:
    //     "@scope/pkg/sub" -> node_modules/@scope/pkg/sub{.js,.ts,...}
    const bm = spec.match(/^((?:@[^/]+\/)?[^/]+)\/(.+)$/);
    if (bm) {
      const parentDir = ctx.parentURL ? path.dirname(fileURLToPath(ctx.parentURL)) : process.cwd();
      const pkgDir = findPkgDir(parentDir, bm[1]);
      if (pkgDir) {
        const r = tryResolve(path.join(pkgDir, bm[2]));
        if (r) return { url: pathToFileURL(r).href, shortCircuit: true };
      }
    }
    throw e;
  }

  // 4. package "exports" often yields an extensionless target; fix it up.
  if (res && typeof res.url === "string" && res.url.startsWith("file:")) {
    const p = fileURLToPath(res.url);
    if (!isFile(p)) {
      const f = tryResolve(p);
      if (f) return { url: pathToFileURL(f).href, shortCircuit: true, format: res.format };
    }
  }
  return res;
}
