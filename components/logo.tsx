import Link from "next/link";
import { brand } from "@/lib/brand";

export function Logo() {
  return (
    <Link href="/" className="logo" aria-label={`${brand.name} home`}>
      <span className="logo-mark" aria-hidden="true">
        ✓
      </span>
      <span>{brand.wordmark}</span>
    </Link>
  );
}
