import type { ComponentPropsWithRef } from "react";
import Link from "next/link";
import styles from "./button.module.css";

type ButtonProps = ComponentPropsWithRef<"button"> & {
  variant?: "primary" | "accent" | "secondary";
  size?: "default" | "large";
};

type ButtonLinkProps = ComponentPropsWithRef<typeof Link> & {
  variant?: "primary" | "accent" | "secondary";
  size?: "default" | "large";
};

export function ButtonLink({ variant = "primary", size = "default", className, ...props }: ButtonLinkProps) {
  return (
    <Link
      className={[styles.button, styles[variant], size === "large" && styles.large, className].filter(Boolean).join(" ")}
      {...props}
    />
  );
}

export function Button({
  variant = "primary",
  size = "default",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[
        styles.button,
        styles[variant],
        size === "large" && styles.large,
        className,
      ].filter(Boolean).join(" ")}
      {...props}
    />
  );
}
