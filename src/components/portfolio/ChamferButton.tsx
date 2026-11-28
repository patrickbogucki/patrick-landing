"use client";

import { ArrowUpRight } from "lucide-react";

interface ChamferButtonProps {
  id: string;
  label: string;
  href: string;
  isExternal?: boolean;
  mirrorOnly?: boolean;
  isActive?: boolean;
  isPressed?: boolean;
  onRegisterEl?: (id: string, el: HTMLElement | null) => void;
  onActivate?: (id: string) => void;
  onDeactivate?: (id: string) => void;
  onPressChange?: (id: string | null) => void;
}

export function ChamferButton({
  id,
  label,
  href,
  isExternal = true,
  mirrorOnly = false,
  isActive = false,
  isPressed = false,
  onRegisterEl,
  onActivate,
  onDeactivate,
  onPressChange,
}: ChamferButtonProps) {
  const faceClass = [
    "chamfer-btn-face",
    isActive ? "is-active" : "",
    isPressed ? "is-pressed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (mirrorOnly) {
    return (
      <span className="chamfer-btn-link">
        <span className={faceClass}>
          {label}
          <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        </span>
      </span>
    );
  }

  return (
    <a
      ref={(el) => onRegisterEl?.(id, el)}
      className="chamfer-btn-link"
      href={href}
      target={isExternal ? "_blank" : undefined}
      rel={isExternal ? "noopener noreferrer" : undefined}
      onMouseEnter={() => onActivate?.(id)}
      onMouseLeave={() => {
        onDeactivate?.(id);
        onPressChange?.(null);
      }}
      onFocus={() => onActivate?.(id)}
      onBlur={() => {
        onDeactivate?.(id);
        onPressChange?.(null);
      }}
      onPointerDown={() => onPressChange?.(id)}
      onPointerUp={() => onPressChange?.(null)}
    >
      <span className={faceClass}>
        {label}
        <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      </span>
    </a>
  );
}
