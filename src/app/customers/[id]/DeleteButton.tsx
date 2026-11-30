"use client";

import { useState } from "react";
import { deleteSet } from "../../actions";
import { ui } from "@/lib/ui";

export function DeleteButton({ id, customerId, language }: { id: string; customerId: string; language: string }) {
  const t = ui(language);
  const [ask, setAsk] = useState(false);
  if (!ask) {
    return (
      <button type="button" className="btn btn-small btn-danger" onClick={() => setAsk(true)}>
        🗑 {t.remove}
      </button>
    );
  }
  return (
    <form action={deleteSet} className="chips">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="customerId" value={customerId} />
      <span style={{ fontWeight: 800, alignSelf: "center" }}>{t.sure}</span>
      <button className="btn btn-small btn-danger" type="submit">{t.yesRemove}</button>
      <button className="btn btn-small" type="button" onClick={() => setAsk(false)}>{t.no}</button>
    </form>
  );
}
