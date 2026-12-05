export class FFIError extends Error {}

export function dlopen(name, defs) {
  throw new Error(`bun:ffi unavailable on node runtime (dlopen ${name})`);
}

export function ptr(value) {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return value;
}

export function toArrayBuffer(value) {
  if (value instanceof ArrayBuffer) return value;
  if (ArrayBuffer.isView(value)) return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
  return value;
}

export function toBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  return Buffer.from(value);
}

export function read(pointer, offset, length) {
  return pointer.subarray(offset, offset + length);
}

export const FFIType = {
  char: "char", i8: "i8", i16: "i16", i32: "i32", i64: "i64",
  u8: "u8", u16: "u16", u32: "u32", u64: "u64",
  f32: "f32", f64: "f64", bool: "bool", ptr: "ptr", void: "void",
  cstring: "cstring", function: "function", buffer: "buffer",
};

export const CString = (s) => `${s}\0`;

export default { dlopen, ptr, toArrayBuffer, toBuffer, read, FFIType, CString, FFIError };
