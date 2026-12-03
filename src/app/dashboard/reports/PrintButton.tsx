"use client";

import Icon from "@/components/Icon";

/** Opens every collapsed section, then the browser's print / save-as-PDF dialog. */
export default function PrintButton() {
  return (
    <button
      type="button"
      className="btn-ghost no-print"
      onClick={() => {
        document.querySelectorAll("details").forEach(d => (d.open = true));
        window.print();
      }}
    >
      <Icon name="upload" className="h-4 w-4" />
      Export PDF
    </button>
  );
}
