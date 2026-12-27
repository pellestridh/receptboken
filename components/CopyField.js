"use client";
import { useState } from "react";

// Ett skrivskyddat fält med en Kopiera-knapp, för adresser som ska in i en annan app.
export default function CopyField({ value, disabled }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 2000); } catch {}
  };
  return (
    <span className="arow" style={{ flexWrap: "nowrap" }}>
      <input className="tin" readOnly value={value} onFocus={(e) => e.target.select()} style={{ flex: 1, minWidth: 0 }} />
      {!disabled && <button className="btn ghost" type="button" onClick={copy}>{done ? "Kopierad" : "Kopiera"}</button>}
    </span>
  );
}
