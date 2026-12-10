import { useState } from "react";
import { useParams } from "react-router";
import { encodeViewer, useViewer } from "@/lib/auth";
import { Floor } from "@/components/floor/Floor";
import { useFloorData } from "@/components/floor/data";
import { EditorProvider } from "@/components/editor/EditorContext";

export default function FloorPage() {
  const { slug } = useParams();
  const { viewer } = useViewer();
  const [version, setVersion] = useState(0);
  const panels = useFloorData(viewer, version);
  if (!panels) return <div className="floor-loading" aria-busy="true" />;
  if (panels === "failed")
    return (
      <main className="auth-page">
        <div className="auth-card">
          <h1 className="auth-h">The panels didn't load</h1>
          <p className="auth-text">The site couldn't reach its data. Check your connection, then try again.</p>
          <button type="button" className="ed-btn is-primary self-start" onClick={() => setVersion((v) => v + 1)}>
            Try again
          </button>
        </div>
      </main>
    );
  // Re-key by viewer so switching persona rebuilds the Floor, and any open editor, from what that viewer may see.
  return (
    <EditorProvider key={encodeViewer(viewer)} onPublished={() => setVersion((v) => v + 1)}>
      <Floor panels={panels} initialSlug={slug} />
    </EditorProvider>
  );
}
