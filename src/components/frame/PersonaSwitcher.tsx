import { encodeViewer, decodeViewer, personasEnabled, useViewer } from "@/lib/auth";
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
    </label>
  );
}
