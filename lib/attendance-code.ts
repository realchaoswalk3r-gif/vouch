import { stringToHex, type Address, type Hex } from "viem";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 16;

export function normalizeAttendanceCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function formatAttendanceCode(value: string) {
  return normalizeAttendanceCode(value)
    .slice(0, CODE_LENGTH)
    .match(/.{1,4}/g)
    ?.join("-") ?? "";
}

export function attendanceCodeBytes(value: string): Hex | undefined {
  const normalized = normalizeAttendanceCode(value);
  const validCharacters = [...normalized].every((character) => CODE_ALPHABET.includes(character));

  if (normalized.length !== CODE_LENGTH || !validCharacters) return undefined;
  return stringToHex(normalized, { size: 32 });
}

export function createAttendanceCode() {
  const random = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  const normalized = Array.from(random, (byte) => CODE_ALPHABET[byte & 31]).join("");
  return formatAttendanceCode(normalized);
}

export function attendanceCodeStorageKey(pactId: bigint | string, address: Address) {
  return `vouch:attendance-code:${pactId}:${address.toLowerCase()}`;
}
