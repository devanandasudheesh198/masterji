"use client";

import Link from "next/link";
import { useState } from "react";

export type CustomerRow = {
  id: string;
  name: string;
  garment: string;
  date: string;
  when: number;
  preview: string;
  count: number;
};

export function CustomerList({ rows }: { rows: CustomerRow[] }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? rows.filter((r) => r.name.toLowerCase().includes(needle) || r.garment.toLowerCase().includes(needle))
    : rows;

  return (
    <section>
      <input
        className="input"
        type="search"
        placeholder="🔍  Find a customer by name"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Find a customer by name"
      />
      {rows.length === 0 ? (
        <p className="empty">No customers yet.<br />Tap the red button and say a name and measurements.</p>
      ) : shown.length === 0 ? (
        <p className="empty">No one called “{q}”.</p>
      ) : (
        <ul className="list">
          {shown.map((r) => (
            <li key={r.id}>
              <Link href={`/customers/${r.id}`} className="row">
                <div className="row-name">{r.name}</div>
                <div className="row-meta">
                  {r.garment ? `${r.garment} · ${r.date}` : "No measurements yet"}
                  {r.count > 1 ? ` · ${r.count} entries` : ""}
                </div>
                {r.preview && <div className="row-nums">{r.preview}</div>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
