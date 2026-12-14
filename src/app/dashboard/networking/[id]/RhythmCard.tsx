"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/Toast";
import { rhythmLabel } from "@/lib/networking-rhythm";
import { setRhythm } from "../person-actions";
import RhythmPicker, { rhythmValue } from "../ui/RhythmPicker";

/** Change how often to be in touch, saved as soon as you pick. */
export default function RhythmCard({
  contactId,
  cadence,
  children,
}: {
  contactId: string;
  cadence: number | null;
  /** Stats shown under the picker. */
  children?: React.ReactNode;
}) {
  const toast = useToast();
  const [value, setValue] = useState(rhythmValue(cadence));
  const [, startTransition] = useTransition();

  function save(days: string) {
    const previous = value;
    setValue(days);
    startTransition(async () => {
      const f = new FormData();
      f.set("id", contactId);
      f.set("days", days);
      const r = await setRhythm(f);
      if (r.ok) toast.success(`Rhythm: ${rhythmLabel(Number(days))}`);
      else {
        setValue(previous);
        toast.error(r.error);
      }
    });
  }

  return (
    <section aria-labelledby="rhythm-heading" className="card">
      <h2 id="rhythm-heading" className="section-title mb-1">
        Rhythm
      </h2>
      <p className="mb-3 text-sm text-muted">
        How often you&apos;d like to be in touch. Today reminds you when
        it&apos;s time.
      </p>
      <RhythmPicker
        value={value}
        onChange={save}
        hideLabel
        label="Stay in touch"
      />
      {children}
    </section>
  );
}
