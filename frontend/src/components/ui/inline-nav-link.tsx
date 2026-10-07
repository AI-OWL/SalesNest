"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * A link that is safe to render inside another <a> (card bodies are often wrapped in one).
 * Nested anchors are invalid HTML, so this is a focusable span that navigates itself.
 */
export function InlineNavLink({
  href,
  children,
  className,
  label,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  label?: string;
}) {
  const router = useRouter();
  function go(event: React.SyntheticEvent) {
    event.preventDefault();
    event.stopPropagation();
    router.push(href);
  }
  return (
    <span
      role="link"
      tabIndex={0}
      aria-label={label}
      className={cn("cursor-pointer font-medium text-[color:var(--blue)] hover:underline focus-visible:underline focus-visible:outline-none", className)}
      onClick={go}
      onKeyDown={(event) => {
        if (event.key === "Enter") go(event);
      }}
    >
      {children}
    </span>
  );
}
