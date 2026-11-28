import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "primary";
  size?: "md" | "sm";
}

export function Button({ variant = "default", size = "md", className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn("btn", variant === "primary" && "primary", size === "sm" && "sm", className)} {...props} />;
}
