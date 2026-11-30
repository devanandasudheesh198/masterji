"use client";

import { useState } from "react";
import { deleteSet } from "../../actions";

export function DeleteButton({ id, customerId }: { id: string; customerId: string }) {
  const [ask, setAsk] = useState(false);
  if (!ask) {
    return (
      <button type="button" className="btn btn-small btn-danger" onClick={() => setAsk(true)}>
        🗑 Remove this page
      </button>
    );
  }
  return (
    <form action={deleteSet} className="chips">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="customerId" value={customerId} />
      <span style={{ fontWeight: 800, alignSelf: "center" }}>Remove for good?</span>
      <button className="btn btn-small btn-danger" type="submit">Yes, remove</button>
      <button className="btn btn-small" type="button" onClick={() => setAsk(false)}>No</button>
    </form>
  );
}
