import { DatabaseSync } from "node:sqlite";

function wrapStatement(stmt) {
  const api = {
    all: (...a) => stmt.all(...a),
    get: (...a) => stmt.get(...a),
    run: (...a) => stmt.run(...a),
    iterate: (...a) => stmt.iterate(...a),
    values: (...a) => {
      const rows = stmt.all(...a);
      const names = stmt.columns().map((c) => c.name);
      return rows.map((row) => names.map((name) => row[name]));
    },
    finalize: () => {},
    safeIntegers: () => api,
    raw: () => api,
  };
  Object.defineProperty(api, "columnNames", {
    get: () => stmt.columns().map((c) => c.name),
  });
  Object.defineProperty(api, "columns", {
    get: () => stmt.columns(),
  });
  return api;
}

export class Database {
  constructor(filename, options = {}) {
    const opts = {};
    if (options.readonly === true || options.readOnly === true || options.create === false) opts.readOnly = true;
    if (options.enableForeignKeyConstraints !== undefined) opts.enableForeignKeyConstraints = options.enableForeignKeyConstraints;
    if (options.allowExtension === true) opts.allowExtension = true;
    if (options.timeout !== undefined) opts.timeout = options.timeout;
    this._db = new DatabaseSync(filename, opts);
  }
  prepare(sql) {
    return wrapStatement(this._db.prepare(sql));
  }
  query(sql) {
    return wrapStatement(this._db.prepare(sql));
  }
  exec(sql) {
    this._db.exec(sql);
    return this;
  }
  run(sql, ...params) {
    return this._db.prepare(sql).run(...params);
  }
  get(sql, ...params) {
    return this._db.prepare(sql).get(...params);
  }
  all(sql, ...params) {
    return this._db.prepare(sql).all(...params);
  }
  close() {
    this._db.close();
  }
  loadExtension(p) {
    if (typeof this._db.loadExtension === "function") return this._db.loadExtension(p);
    throw new Error("bun:sqlite loadExtension unsupported on node sqlite");
  }
  serialize() {
    throw new Error("bun:sqlite serialize unsupported on node sqlite");
  }
  transaction(fn) {
    const db = this._db;
    return function (...args) {
      db.exec("BEGIN");
      try {
        const result = fn.apply(this, args);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        try { db.exec("ROLLBACK"); } catch {}
        throw error;
      }
    };
  }
}

export const constants = {};
export default { Database, constants };
