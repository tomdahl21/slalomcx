import { authMode, encodeViewer, decodeViewer, personasEnabled, useViewer } from "@/lib/auth";
import { canInvite } from "@/lib/permissions";
import { Link, useLocation } from "react-router";
import { getRepository, resetLocalData, type PersonView } from "@/lib/repo";
import { useEffect, useState } from "react";

/** Dev only. Compiled out of production builds (personasEnabled is false there). */
export function PersonaSwitcher() {
  const { viewer, setViewer } = useViewer();
  const [people, setPeople] = useState<PersonView[]>([]);
  useEffect(() => {
    if (!personasEnabled) return;
    getRepository()
      .listPeople({ asViewer: { kind: "admin", personId: "dev-switcher" } })
      .then(setPeople);
  }, []);
  if (!personasEnabled) return null;
  return (
    <label className="persona">
      <span className="frame-dim">Viewing as</span>
      <select value={encodeViewer(viewer)} onChange={(e) => setViewer(decodeViewer(e.target.value))}>
        <optgroup label="Visitor">
          <option value="anonymous">Visitor (signed out)</option>
        </optgroup>
        <optgroup label="Member">
          {people.map((p) => (
            <option key={p.id} value={`member:${p.id}`}>
              {p.displayName}
            </option>
          ))}
        </optgroup>
        <optgroup label="Staff">
          <option value="curator:p19">Curator (as Gus Abernathy)</option>
          <option value="admin:p11">Admin (as Priya Venkataraman)</option>
        </optgroup>
      </select>
      <button
        type="button"
        className="frame-dim underline underline-offset-2"
        onClick={() => {
          resetLocalData();
          window.location.reload();
        }}
      >
        Reset edits
      </button>
      {canInvite(viewer) && (
        <Link to="/invite" className="frame-dim underline underline-offset-2">
          Invite people
        </Link>
      )}
    </label>
  );
}

/** Bottom of the screen: the persona switcher in dev, or who you're signed in as. */
export function AccountBar() {
  const { auth, account, viewer } = useViewer();
  const { pathname } = useLocation();
  const [named, setNamed] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (viewer.kind === "anonymous") return;
    getRepository()
      .listPeople({ asViewer: viewer })
      .then((ps) => {
        const me = ps.find((p) => p.id === viewer.personId);
        if (me) setNamed({ id: me.id, name: me.displayName });
      })
      .catch(() => {});
  }, [viewer]);
  // The sign-in and invite pages are their own thing: no frame furniture there.
  if (pathname === "/sign-in" || pathname === "/welcome" || pathname === "/invite") return null;
  if (personasEnabled) return <PersonaSwitcher />;
  if (authMode !== "cloud" || auth?.status !== "signed-in" || !account) return null;
  const name = viewer.kind !== "anonymous" && named?.id === viewer.personId ? named.name : null;
  return (
    <div className="persona">
      <Link to="/sign-in" className="frame-dim">
        Signed in as {name ?? auth.email}
      </Link>
      {canInvite(viewer) && (
        <Link to="/invite" className="frame-dim underline underline-offset-2">
          Invite people
        </Link>
      )}
      <button type="button" className="frame-dim underline underline-offset-2" onClick={() => account.signOut()}>
        Sign out
      </button>
    </div>
  );
}
