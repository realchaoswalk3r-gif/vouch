import { formatEther, type Address } from "viem";

export function shortAddress(address: Address | string, size = 4) {
  return `${address.slice(0, size + 2)}…${address.slice(-size)}`;
}

export function formatMon(value: bigint) {
  const formatted = Number(formatEther(value));
  return `${formatted.toLocaleString(undefined, { maximumFractionDigits: 4 })} MON`;
}

export function formatDate(timestamp: bigint | number) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(Number(timestamp) * 1000));
}

export function formatCountdown(targetSeconds: bigint | number, nowMs = Date.now()) {
  const difference = Number(targetSeconds) * 1000 - nowMs;
  const absolute = Math.abs(difference);
  const days = Math.floor(absolute / 86_400_000);
  const hours = Math.floor((absolute % 86_400_000) / 3_600_000);
  const minutes = Math.floor((absolute % 3_600_000) / 60_000);
  const value = days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  return difference >= 0 ? `in ${value}` : `${value} ago`;
}
