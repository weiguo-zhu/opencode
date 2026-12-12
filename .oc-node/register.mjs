import { register } from "node:module";
import "./bun-shim.mjs";
register("./hooks.mjs", import.meta.url);
