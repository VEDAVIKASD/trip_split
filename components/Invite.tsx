import { useState } from "react";
import { connected } from "../lib/remote";
import type { Trip } from "../lib/domain";
export default function Invite({ trip }: { trip: Trip }) {
  const [status, setStatus] = useState("");
  const url = new URL(location.href);
  const path = "/join/" + trip.invite;
  url.search = "";
  if (
    location.protocol === "file:" ||
    document.documentElement.dataset.portable === "true"
  )
    url.hash = path;
  else {
    url.pathname = path;
    url.hash = "";
  }
  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(what + " copied");
    } catch {
      setStatus("Select and copy the text below.");
    }
  }
  return (
    <article className="invite-card">
      <strong>{trip.name}</strong>
      <p>
        {connected
          ? "Send the link to a traveller, or share the join code."
          : "This local invite works in this browser’s workspace."}
      </p>
      <small>Join code</small>
      <p className="code">{trip.invite}</p>
      <input
        aria-label="Trip invitation link"
        readOnly
        value={url.href}
        onFocus={(e) => e.target.select()}
      />
      <div className="actions">
        <button
          className="primary"
          onClick={() => copy(url.href, "Invite link")}
        >
          Copy invite link
        </button>
        <button onClick={() => copy(trip.invite, "Code")}>Copy code</button>
        {typeof navigator.share === "function" && (
          <button
            onClick={async () => {
              try {
                await navigator.share({ title: trip.name, url: url.href });
              } catch (e) {
                if (!(e instanceof Error && e.name === "AbortError"))
                  setStatus("Use Copy invite link to share.");
              }
            }}
          >
            Share
          </button>
        )}
      </div>
      <small role="status">{status}</small>
    </article>
  );
}
