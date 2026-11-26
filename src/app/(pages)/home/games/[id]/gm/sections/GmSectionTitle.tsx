import React from "react";

/** Shared text style for section headings, including collapsible headers. */
export const gmSectionTitleTextClassName = "text-base font-semibold text-black";

export function GmSectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className={`${gmSectionTitleTextClassName} mb-6`}>{children}</h2>;
}
