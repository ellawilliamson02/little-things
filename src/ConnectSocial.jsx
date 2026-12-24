import React, { useState } from "react";
import { db } from "./sync";
export default function ConnectSocial() {
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  async function approve() {
    setBusy(true);
    setFailed(false);
    try {
      const {
        data: { session },
      } = await db.auth.getSession();
      if (!session) throw Error();
      const r = await fetch("/api/social/oauth?op=approve", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          Object.fromEntries(new URLSearchParams(location.hash.split("?")[1])),
        ),
      });
      if (!r.ok) throw Error();
      const { destination } = await r.json();
      if (new URL(destination).origin !== "https://chatgpt.com") throw Error();
      location.replace(destination);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return (
    <div className="gate">
      <div className="book">
        <div className="cloth">
          <BrandMark />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            approve();
          }}
        >
          <h2>Connect Social to ChatGPT?</h2>
          <p>
            ChatGPT can read shared Social data, record Metricool analytics,
            suggest ideas, save creative notes and match confirmed posts.
          </p>
          <p>
            This connection excludes personal planner tasks and publishing. It
            can work in the background until revoked.
          </p>
          <p>Only continue if you started this connection in ChatGPT.</p>
          {failed && (
            <p role="alert">
              Couldn’t connect. Check Studio membership and restart the
              connection in ChatGPT.
            </p>
          )}
          <button className="solid" disabled={busy}>
            {busy ? "Connecting…" : "Allow Social access"}
          </button>
          <button
            type="button"
            onClick={() => location.assign("/?social=1#/social")}
          >
            Cancel
          </button>
        </form>
      </div>
    </div>
  );
}
import { Brand as BrandMark } from "./Art";
