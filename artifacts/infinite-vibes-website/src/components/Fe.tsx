import type { CSSProperties, ReactNode } from "react";
export function Fe({ rows, children, style }: { rows: number; children: ReactNode; style?: CSSProperties }) {
  return <div className="fe" style={{ ["--rows" as string]: rows, ...style }}>{children}</div>;
}
export function Block({ area, className = "", children }: { area: string; className?: string; children: ReactNode }) {
  return <div className={`fe-block ${className}`} style={{ ["--area" as string]: area }}>{children}</div>;
}
