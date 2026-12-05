// Minimal Bun runtime shim for running opencode source under Node.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync as _spawnSync } from "node:child_process";
import { Worker as NodeWorker, isMainThread, parentPort } from "node:worker_threads";

let stringWidth;
try {
  stringWidth = (await import("string-width")).default;
} catch {
  stringWidth = (s) => String(s).length;
}

function hash(x) {
  const s = typeof x === "string" ? x : JSON.stringify(x);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

async function stdinText() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks.map((c) => (Buffer.isBuffer(c) ? c : Buffer.from(c)))).toString("utf8");
}

const Bun = {
  version: "1.3.14",
  revision: "node-shim",
  env: process.env,
  argv: process.argv,
  main: process.argv[1],
  cwd: () => process.cwd(),
  stringWidth: (s) => {
    try { return stringWidth(String(s)); } catch { return String(s).length; }
  },
  hash,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  stdin: { text: stdinText },
  file: (p) => {
    const abs = path.resolve(String(p));
    return {
      text: () => fsp.readFile(abs, "utf8"),
      json: async () => JSON.parse(await fsp.readFile(abs, "utf8")),
      arrayBuffer: async () => {
        const b = await fsp.readFile(abs);
        return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
      },
      bytes: async () => new Uint8Array(await fsp.readFile(abs)),
      blob: async () => new Blob([await fsp.readFile(abs)]),
      exists: async () => { try { await fsp.access(abs); return true; } catch { return false; } },
      stream: () => fs.createReadStream(abs),
      size: (() => { try { return fs.statSync(abs).size; } catch { return 0; } })(),
    };
  },
  write: async (p, data) => {
    const abs = path.resolve(String(p));
    const d = data instanceof Uint8Array ? data : Buffer.from(typeof data === "string" ? data : String(data));
    await fsp.mkdir(path.dirname(abs), { recursive: true });
    await fsp.writeFile(abs, d);
    return d.length;
  },
  which: (cmd) => {
    for (const d of (process.env.PATH || "").split(":")) {
      const p = path.join(d, cmd);
      try { fs.accessSync(p, fs.constants.X_OK); return p; } catch {}
    }
    return null;
  },
  spawnSync: (...a) => _spawnSync(...a),
  gc: () => global.gc && global.gc(),
};

if (!globalThis.Bun) globalThis.Bun = Bun;

if (isMainThread) {
  if (!globalThis.Worker) {
    class WebWorker extends EventTarget {
      constructor(url, options = {}) {
        super();
        const src =
          url instanceof URL
            ? url
            : String(url).startsWith("file:")
              ? new URL(String(url))
              : pathToFileURL(path.resolve(String(url)));
        const opts = { execArgv: process.execArgv };
        if (options && options.env) opts.env = options.env;
        if (options && options.workerData !== undefined) opts.workerData = options.workerData;
        this._w = new NodeWorker(src, opts);
        this.onmessage = null;
        this.onerror = null;
        this.onmessageerror = null;
        this._w.on("message", (data) => {
          const ev = { type: "message", data, target: this };
          if (typeof this.onmessage === "function") this.onmessage.call(this, ev);
          const evt = new Event("message");
          evt.data = data;
          this.dispatchEvent(evt);
        });
        this._w.on("error", (err) => {
          process.stderr.write("[WORKER-ERROR] " + (err && err.stack ? err.stack : String(err)) + "\n");
          if (typeof this.onerror === "function") this.onerror.call(this, err);
        });
        this._w.on("messageerror", (err) => {
          if (typeof this.onmessageerror === "function") this.onmessageerror.call(this, err);
        });
      }
      postMessage(data, transfer) {
        this._w.postMessage(data, transfer);
      }
      terminate() {
        return this._w.terminate();
      }
    }
    globalThis.Worker = WebWorker;
  }
} else {
  globalThis.self = globalThis;
  globalThis.onmessage = null;
  globalThis.onerror = null;
  globalThis.onmessageerror = null;
  const et = new EventTarget();
  if (typeof globalThis.addEventListener !== "function") globalThis.addEventListener = et.addEventListener.bind(et);
  if (typeof globalThis.removeEventListener !== "function") globalThis.removeEventListener = et.removeEventListener.bind(et);
  if (typeof globalThis.dispatchEvent !== "function") globalThis.dispatchEvent = et.dispatchEvent.bind(et);
  if (typeof globalThis.postMessage !== "function") {
    globalThis.postMessage = (data, transfer) => parentPort.postMessage(data, transfer);
  }
  if (typeof globalThis.close !== "function") {
    globalThis.close = () => process.exit(0);
  }
  parentPort.on("message", (data) => {
    const ev = { type: "message", data, target: globalThis };
    if (typeof globalThis.onmessage === "function") globalThis.onmessage.call(globalThis, ev);
    if (typeof globalThis.dispatchEvent === "function") {
      const evt = new Event("message");
      evt.data = data;
      globalThis.dispatchEvent(evt);
    }
  });
}
