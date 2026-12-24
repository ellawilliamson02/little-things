import ConnectSocial from "./ConnectSocial";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { db, storeFor } from "./sync";
import Planner from "./Planner";
import { Brand, Cup } from "./Art";
import "./style.css";

function Login({ issue, retry }) {
  const [setup, set] = useState(false),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const { email, password, invitation } = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    B(true);
    M("");
    try {
      if (setup) {
        const { error } = await db.functions.invoke("activate", {
          body: {
            email: email.trim(),
            password,
            invitation: invitation.trim(),
          },
        });
        if (error)
          throw Error(
            "Check the invitation and email. If already activated, sign in instead.",
          );
        set(false);
      }
      const { error } = await db.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw Error("Check your email and password, then try again.");
    } catch (e) {
      M(navigator.onLine ? e.message : "Connect to the internet to sign in.");
    } finally {
      B(false);
    }
  }
  return (
    <div className="gate">
      <div className="book">
        <div className="cloth">
          <Brand />
          <Cup />
        </div>
        <form onSubmit={submit}>
          <h2>{setup ? "Open your planner" : "Welcome back"}</h2>
          <label>
            Email
            <input type="email" name="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete={setup ? "new-password" : "current-password"}
              minLength={setup ? 12 : 1}
              placeholder={setup ? "At least 12 characters" : ""}
              required
            />
          </label>
          {setup && (
            <label>
              One-time invitation
              <input
                name="invitation"
                required
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>
          )}
          {(issue || msg) && <p role="alert">{msg || issue}</p>}
          <button disabled={busy} className="solid">
            {busy ? "Opening…" : setup ? "Set my password" : "Sign in"}
          </button>
          <button
            type="button"
            onClick={() => {
              set(!setup);
              M("");
            }}
          >
            {setup ? "Back to sign in" : "First time? Use your invitation"}
          </button>
          {issue && (
            <button type="button" onClick={retry}>
              Retry connection
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
function App() {
  const [store, S] = useState(),
    [issue, I] = useState("");
  useEffect(() => {
    let version = 0,
      active;
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      const n = ++version;
      if (!session) {
        active = null;
        S(null);
        return;
      }
      const uid = session.user.id,
        key = "lt.allowed." + uid;
      if (uid === active && event !== "SIGNED_IN") return;
      const show = () => {
        if (n === version && active !== uid) {
          active = uid;
          I("");
          S(storeFor(uid));
        }
      };
      if (localStorage.getItem(key)) show();
      setTimeout(async () => {
        if (n !== version) return;
        const { data, error } = await db.rpc("planner_owner").retry(false);
        if (n !== version) return;
        if (error) {
          if (active !== uid) {
            I("Please reconnect to verify your sign-in.");
            S(null);
          }
          return;
        }
        if (data) {
          localStorage.setItem(key, "1");
          show();
        } else {
          localStorage.removeItem(key);
          I("This login does not own this planner.");
          await db.auth.signOut({ scope: "local" });
        }
      }, 0);
    });
    return () => {
      version++;
      subscription.unsubscribe();
    };
  }, []);
  if (store === undefined)
    return (
      <div className="gate">
        <Brand />
      </div>
    );
  if (store && location.hash.startsWith("#/connect-social?"))
    return <ConnectSocial />;
  return store ? (
    <Planner
      store={store}
      logout={async () => {
        if (store.get().queue.length) return;
        const {
          data: { session },
        } = await db.auth.getSession();
        if (session) {
          localStorage.removeItem("lt.allowed." + session.user.id);
          localStorage.removeItem("lt.v1." + session.user.id);
        }
        await db.auth.signOut({ scope: "local" });
      }}
    />
  ) : (
    <Login issue={issue} retry={() => location.reload()} />
  );
}
createRoot(document.getElementById("root")).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
