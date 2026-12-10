import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isSignedIn, isStaff, useViewer, type Actor } from "@/lib/auth";
import { getRepository, PublishBlockedError, type PersonPatch } from "@/lib/repo";
import { Block, Space, Theme, type Media, type Pos, type PublishIssue, type Work } from "@/lib/schema";
import { mediaIdsOf } from "@/lib/schema/space";
import { STARTER_THEMES, type StarterId } from "@/lib/theme/starters";
import { blobToDataUrl, processImage, MediaLimitError } from "@/lib/media/resize";
import { cloud } from "@/lib/media/cloud";
import { mediaPath, storedUrl, UploadError } from "@/lib/media/store";
import type { PanelData } from "@/components/floor/data";
import { clampPos, moveTo, placeNew, toFree, toStack } from "@/lib/layout";
import type { ReviewReason } from "@/lib/review";

export type EditorMode = "edit" | "preview" | "review";
export type SaveStatus = { kind: "idle" | "saving" | "saved" | "invalid" | "error"; message?: string };

type BlockType = Block["type"];

type EditorState = {
  mode: EditorMode | null;
  personId: string | null;
  data: PanelData | null;
  selected: string | null; // a block id, or "theme"
  status: SaveStatus;
  issues: PublishIssue[];
  note?: { from: string; text: string };
  notice?: string;
  /** The first-time path: which step, or null when it's closed. */
  guide: number | null;
  canUndo: boolean;
  canRedo: boolean;
  /** Why the saved draft needs a curator. Empty: Publish puts it live. Null: nothing saved to send yet. */
  reasons: ReviewReason[] | null;
  /** Uploads in progress, by media id: 0 to 1, and why it stopped if it did. */
  uploads: Record<string, { progress: number; failed?: string }>;
  /** Local previews of images still uploading, by media id. */
  previews: Record<string, string>;
};

type EditorApi = EditorState & {
  pendingReviews: string[];
  canEdit: (personId: string) => boolean;
  start: (base: PanelData) => Promise<void>;
  startReview: (base: PanelData) => Promise<void>;
  close: () => void;
  setMode: (m: EditorMode) => void;
  select: (id: string | null) => void;
  updateBlock: (id: string, next: Block) => void;
  addBlock: (type: BlockType) => void;
  removeBlock: (id: string) => void;
  moveBlock: (id: string, dir: -1 | 1) => void;
  moveBlockTo: (id: string, index: number) => void;
  setPos: (id: string, pos: Pos) => void;
  setPlacement: (placement: Space["placement"]) => boolean;
  /** Replace a block with the same id, or add it at the end. */
  upsertBlock: (b: Block) => void;
  undo: () => void;
  redo: () => void;
  setGuide: (step: number | null) => void;
  savePerson: (patch: PersonPatch) => Promise<boolean>;
  setTheme: (patch: Partial<Theme>) => void;
  applyStarter: (id: StarterId) => void;
  addImages: (files: FileList | File[], into?: string) => Promise<void>;
  replaceImage: (blockId: string, file: File) => Promise<void>;
  uploadImage: (file: File) => Promise<Media | null>;
  retryUpload: (mediaId: string) => void;
  updateMedia: (m: Media) => Promise<void>;
  saveWork: (w: Work, addBlock: boolean) => Promise<string | null>;
  submit: () => Promise<void>;
  publish: () => Promise<void>;
  requestChanges: (note: string) => Promise<void>;
  discard: () => Promise<void>;
};

const Ctx = createContext<EditorApi | null>(null);

export function useEditor(): EditorApi {
  const c = useContext(Ctx);
  if (!c) throw new Error("useEditor outside EditorProvider");
  return c;
}

/** Same as useEditor, but returns null outside the editor so view-only renders don't need it. */
export function useMaybeEditor(): EditorApi | null {
  return useContext(Ctx);
}

const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;

function blankBlock(type: BlockType): Block | null {
  const id = uid("b");
  switch (type) {
    case "statement":
      return { id, type, text: "Say the thing you'd say out loud." };
    case "currently":
      return { id, type, text: "Reading something good." };
    case "askMe":
      return { id, type, chips: ["Research", "Workshops", "Coffee"] };
    case "whyHere":
      return { id, type, promptId: "a-day", text: "Write it like you'd tell a friend.", answerThemeIds: [] };
    case "elsewhere":
      return { id, type, links: [{ label: "LinkedIn", url: "https://www.linkedin.com/" }] };
    default:
      return null;
  }
}

export function EditorProvider({ children, onPublished }: { children: ReactNode; onPublished: () => void }) {
  const { viewer } = useViewer();
  const [state, setState] = useState<EditorState>({
    mode: null,
    personId: null,
    data: null,
    selected: null,
    status: { kind: "idle" },
    issues: [],
    guide: null,
    canUndo: false,
    canRedo: false,
    reasons: null,
    uploads: {},
    previews: {},
  });
  // The space being edited lives in a ref as well as in state, so quick changes in a row build on
  // each other and the undo history is plain arrays, not something rebuilt on every render.
  const spaceRef = useRef<Space | null>(null);
  const past = useRef<Space[]>([]);
  const future = useRef<Space[]>([]);
  const lastKey = useRef({ key: "", at: 0 });
  const [pendingReviews, setPending] = useState<string[]>([]);
  const timer = useRef<number>(0);
  const actor = isSignedIn(viewer) ? (viewer as Actor) : null;
  const repo = getRepository();

  const refreshPending = useCallback(async () => {
    setPending(actor ? await repo.listPendingReviews(actor) : []);
  }, [actor, repo]);
  useEffect(() => {
    void refreshPending();
  }, [refreshPending]);

  // Asked of the repository after every save, so the button always says what will happen.
  const refreshReasons = useCallback(
    async (personId: string) => {
      if (!actor || actor.personId !== personId) return;
      try {
        const reasons = await repo.reviewReasons(personId, actor);
        setState((s) => (s.personId === personId ? { ...s, reasons } : s));
      } catch (err) {
        if (import.meta.env.DEV) console.error(err);
      }
    },
    [actor, repo],
  );

  const canEdit = useCallback((personId: string) => !!actor && actor.personId === personId, [actor]);

  const loadNote = useCallback(
    async (personId: string, space: Space) => {
      if (space.state !== "changes_requested") return undefined;
      const last = (await repo.listAudit(personId)).filter((a) => a.action.endsWith("->changes_requested")).at(-1);
      return last?.note ? { from: last.actorId, text: last.note } : undefined;
    },
    [repo],
  );

  const load = useCallback(
    async (base: PanelData, mode: EditorMode) => {
      if (!actor) return;
      const personId = base.person.id;
      const draft = await repo.getDraft(personId, { asViewer: actor });
      const space = draft ?? base.space;
      const works = await repo.listWorks(personId, { asViewer: actor });
      const ids = [
        ...space.blocks.flatMap(mediaIdsOf),
        ...works.flatMap((w) => w.mediaIds),
        ...(space.theme.background.mediaId ? [space.theme.background.mediaId] : []),
      ];
      const media = new Map((await repo.getMedia(ids, { asViewer: actor })).map((m) => [m.id, m]));
      if (base.person.photoMediaId && !media.has(base.person.photoMediaId)) {
        for (const m of await repo.getMedia([base.person.photoMediaId], { asViewer: actor })) media.set(m.id, m);
      }
      spaceRef.current = structuredClone(space);
      past.current = [];
      future.current = [];
      const fresh = space.blocks.length === 0 && !space.publishedAt && mode === "edit";
      const reasons = draft && mode === "edit" ? await repo.reviewReasons(personId, actor) : null;
      const note = await loadNote(personId, space);
      // Uploads carry on across closing and reopening the editor, so keep their progress.
      setState((s) => ({
        mode,
        personId,
        data: { person: base.person, space: structuredClone(space), works, media },
        selected: null,
        status: { kind: draft ? "saved" : "idle", message: draft ? "Draft restored" : undefined },
        issues: [],
        note,
        guide: fresh ? 0 : null,
        canUndo: false,
        canRedo: false,
        reasons,
        uploads: s.uploads,
        previews: s.previews,
      }));
    },
    [actor, repo, loadNote],
  );

  const start = useCallback((base: PanelData) => load(base, "edit"), [load]);
  const startReview = useCallback((base: PanelData) => load(base, "review"), [load]);

  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    spaceRef.current = null;
    setState((s) => ({
      ...s,
      mode: null,
      personId: null,
      data: null,
      selected: null,
      issues: [],
      guide: null,
      reasons: null,
    }));
    onPublished();
  }, [onPublished]);

  // Autosave: validate the whole space, then write the draft. Invalid spaces don't save.
  const persist = useCallback(
    (space: Space) => {
      window.clearTimeout(timer.current);
      setState((s) => ({ ...s, status: { kind: "saving" } }));
      timer.current = window.setTimeout(async () => {
        const parsed = Space.safeParse(space);
        if (!parsed.success) {
          setState((s) => ({ ...s, status: { kind: "invalid", message: friendly(parsed.error.issues[0]) } }));
          return;
        }
        try {
          await repo.saveSpaceDraft(space.personId, parsed.data, actor!);
          setState((s) => ({ ...s, status: { kind: "saved", message: "Saved" } }));
          void refreshReasons(space.personId);
        } catch (err) {
          setState((s) => ({ ...s, status: { kind: "error", message: storageMessage(err) } }));
        }
      }, 450);
    },
    [actor, repo, refreshReasons],
  );

  const commit = useCallback(
    (space: Space, record: boolean, key = "") => {
      const prev = spaceRef.current;
      if (!prev) return;
      if (record) {
        // Typing into one field is one undo step, not one per letter.
        const now = performance.now();
        const same = key && key === lastKey.current.key && now - lastKey.current.at < 1200;
        if (!same) {
          past.current = [...past.current.slice(-99), prev];
          future.current = [];
        }
        lastKey.current = { key, at: now };
      }
      spaceRef.current = space;
      setState((s) =>
        s.data
          ? {
              ...s,
              data: { ...s.data, space },
              issues: [],
              canUndo: past.current.length > 0,
              canRedo: future.current.length > 0,
            }
          : s,
      );
      persist(space);
    },
    [persist],
  );

  const change = useCallback(
    (fn: (space: Space) => Space, key?: string) => {
      if (!spaceRef.current) return;
      commit(fn(structuredClone(spaceRef.current)), true, key);
    },
    [commit],
  );

  const undo = useCallback(() => {
    const prev = past.current.at(-1);
    if (!prev || !spaceRef.current) return;
    past.current = past.current.slice(0, -1);
    future.current = [...future.current, spaceRef.current];
    lastKey.current = { key: "", at: 0 };
    commit(prev, false);
  }, [commit]);

  const redo = useCallback(() => {
    const next = future.current.at(-1);
    if (!next || !spaceRef.current) return;
    future.current = future.current.slice(0, -1);
    past.current = [...past.current, spaceRef.current];
    lastKey.current = { key: "", at: 0 };
    commit(next, false);
  }, [commit]);

  const updateBlock = useCallback(
    (id: string, next: Block) =>
      change((sp) => ({ ...sp, blocks: sp.blocks.map((b) => (b.id === id ? next : b)) }), `block:${id}`),
    [change],
  );

  const addBlock = useCallback(
    (type: BlockType) => {
      const b = blankBlock(type);
      if (!b) return;
      change((sp) => ({
        ...sp,
        blocks: [...sp.blocks, withPos(sp, b)],
      }));
      setState((s) => ({ ...s, selected: b.id }));
    },
    [change],
  );

  const removeBlock = useCallback(
    (id: string) => {
      change((sp) => ({ ...sp, blocks: sp.blocks.filter((b) => b.id !== id) }));
      setState((s) => ({ ...s, selected: s.selected === id ? null : s.selected }));
    },
    [change],
  );

  const moveBlock = useCallback(
    (id: string, dir: -1 | 1) =>
      change((sp) => {
        const i = sp.blocks.findIndex((b) => b.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= sp.blocks.length) return sp;
        const blocks = [...sp.blocks];
        [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
        return { ...sp, blocks };
      }),
    [change],
  );

  const moveBlockTo = useCallback(
    (id: string, index: number) =>
      change((sp) => ({
        ...sp,
        blocks: moveTo(
          sp.blocks,
          sp.blocks.findIndex((b) => b.id === id),
          index,
        ),
      })),
    [change],
  );

  const setPos = useCallback(
    (id: string, pos: Pos) =>
      change(
        (sp) => ({ ...sp, blocks: sp.blocks.map((b) => (b.id === id ? { ...b, pos: clampPos(pos) } : b)) }),
        `pos:${id}`,
      ),
    [change],
  );

  const setPlacement = useCallback(
    (placement: Space["placement"]) => {
      const sp = spaceRef.current;
      if (!sp || sp.placement === placement) return true;
      if (placement === "free") {
        const blocks = toFree(sp.blocks);
        if (!blocks) {
          setState((s) => ({
            ...s,
            notice: "That's too much to lay out freely. Free layout fits about a dozen blocks.",
          }));
          return false;
        }
        change((x) => ({ ...x, placement, blocks }));
      } else change((x) => ({ ...x, placement, blocks: toStack(x.blocks) }));
      return true;
    },
    [change],
  );

  const upsertBlock = useCallback(
    (b: Block) =>
      change(
        (sp) =>
          sp.blocks.some((x) => x.id === b.id)
            ? { ...sp, blocks: sp.blocks.map((x) => (x.id === b.id ? { ...b, pos: x.pos } : x)) }
            : { ...sp, blocks: [...sp.blocks, withPos(sp, b)] },
        `block:${b.id}`,
      ),
    [change],
  );

  const savePerson = useCallback(
    async (patch: PersonPatch) => {
      try {
        const person = await repo.savePerson(state.personId!, patch, actor!);
        setState((s) => (s.data ? { ...s, data: { ...s.data, person }, notice: undefined } : s));
        return true;
      } catch (err) {
        setState((s) => ({ ...s, notice: err instanceof Error ? err.message : String(err) }));
        return false;
      }
    },
    [actor, repo, state.personId],
  );

  const setTheme = useCallback(
    (patch: Partial<Theme>) =>
      change((sp) => ({ ...sp, theme: { ...sp.theme, ...patch } }), `theme:${Object.keys(patch).join()}`),
    [change],
  );
  const applyStarter = useCallback(
    (id: StarterId) => change((sp) => ({ ...sp, theme: { ...STARTER_THEMES[id] } })),
    [change],
  );

  // Upload state lives here, not in the Media row: progress, failures, and a local preview so a new
  // image shows at once. The blobs are kept so a failed upload can be tried again.
  const pending = useRef(new Map<string, { media: Media; files: { path: string; blob: Blob }[] }>());

  const runUpload = useCallback(
    async (id: string) => {
      const job = pending.current.get(id);
      if (!job || !cloud) return;
      const total = job.files.reduce((n, f) => n + f.blob.size, 0) || 1;
      const done = new Map<string, number>();
      const progress = (failed?: string) =>
        setState((s) => ({
          ...s,
          uploads: {
            ...s.uploads,
            [id]: { progress: [...done.values()].reduce((a, b) => a + b, 0) / total, ...(failed ? { failed } : {}) },
          },
        }));
      progress();
      try {
        for (const f of job.files) {
          await cloud.upload(f.path, f.blob, (loaded) => {
            done.set(f.path, loaded);
            progress();
          });
        }
        const ready: Media = { ...job.media, status: "ready" };
        await repo.saveMedia(ready, actor!);
        pending.current.delete(id);
        setState((s) => {
          const { [id]: _done, ...uploads } = s.uploads;
          void _done;
          return s.data ? { ...s, uploads, data: { ...s.data, media: new Map(s.data.media).set(id, ready) } } : s;
        });
        void refreshReasons(job.media.ownerId);
      } catch (err) {
        if (import.meta.env.DEV) console.error(err);
        progress(err instanceof UploadError ? err.message : "The upload didn't finish.");
      }
    },
    [actor, refreshReasons, repo],
  );

  const storeImage = useCallback(
    async (file: File): Promise<Media | null> => {
      const ownerId = state.personId!;
      try {
        const p = await processImage(file);
        const id = uid(`m-${ownerId}`);
        const base = {
          id,
          ownerId,
          kind: "image" as const,
          blurDataUrl: p.blurDataUrl,
          dominantColors: [p.dominant],
          confidentiality: "public" as const,
          createdAt: new Date().toISOString(),
        };
        if (!cloud) {
          // No backend: keep one size, in this browser, as before.
          const r = p.renditions.filter((x) => x.edge <= 1600).at(-1) ?? p.renditions[0];
          const url = await blobToDataUrl(r.blob);
          const m: Media = {
            ...base,
            status: "ready",
            originalKey: `local/${id}`,
            renditions: [
              { label: String(r.edge), url, width: r.width, height: r.height, mime: r.mime, bytes: r.blob.size },
            ],
            bytes: r.blob.size,
          };
          await repo.saveMedia(m, actor!);
          setState((s) => (s.data ? { ...s, data: { ...s.data, media: new Map(s.data.media).set(id, m) } } : s));
          return m;
        }
        // Lovable Cloud: record the row first (the database only accepts files for a row that's
        // uploading), show the block straight away, and upload behind it.
        const files = p.renditions.map((r) => ({
          r,
          path: mediaPath(ownerId, id, `${r.edge}.${r.mime === "image/webp" ? "webp" : "jpg"}`),
        }));
        const m: Media = {
          ...base,
          status: "uploading",
          originalKey: files[files.length - 1].path,
          renditions: files.map(({ r, path }) => ({
            label: String(r.edge),
            url: storedUrl(path),
            width: r.width,
            height: r.height,
            mime: r.mime,
            bytes: r.blob.size,
          })),
          bytes: files.reduce((n, f) => n + f.r.blob.size, 0),
        };
        await repo.saveMedia(m, actor!);
        const show = files.filter((f) => f.r.edge <= 1600).at(-1) ?? files[0];
        const preview = URL.createObjectURL(show.r.blob);
        pending.current.set(id, { media: m, files: files.map((f) => ({ path: f.path, blob: f.r.blob })) });
        setState((s) =>
          s.data
            ? {
                ...s,
                previews: { ...s.previews, [id]: preview },
                uploads: { ...s.uploads, [id]: { progress: 0 } },
                data: { ...s.data, media: new Map(s.data.media).set(id, m) },
              }
            : s,
        );
        void runUpload(id);
        return m;
      } catch (err) {
        setState((s) => ({ ...s, notice: err instanceof MediaLimitError ? err.message : storageMessage(err) }));
        return null;
      }
    },
    [actor, repo, runUpload, state.personId],
  );

  const addImages = useCallback(
    async (files: FileList | File[], into?: string) => {
      const list = Array.from(files).slice(0, 12);
      const added: Media[] = [];
      for (const f of list) {
        const m = await storeImage(f);
        if (m) added.push(m);
      }
      if (!added.length) return;
      const ids = added.map((m) => m.id);
      if (into) {
        change((sp) => ({
          ...sp,
          blocks: sp.blocks.map((b) =>
            b.id === into && b.type === "media"
              ? {
                  ...b,
                  mediaIds: [...b.mediaIds, ...ids],
                  treatment:
                    b.mediaIds.length + ids.length > 1 && b.treatment.id === "plain"
                      ? { id: "pile", props: {} }
                      : b.treatment,
                }
              : b,
          ),
        }));
        setState((s) => ({ ...s, selected: into }));
      } else {
        const b: Block = {
          id: uid("b"),
          type: "media",
          mediaIds: ids,
          treatment: { id: ids.length > 1 ? "pile" : "plain", props: {} },
        };
        change((sp) => ({
          ...sp,
          blocks: [...sp.blocks, withPos(sp, b)],
        }));
        setState((s) => ({ ...s, selected: b.id }));
      }
    },
    [change, storeImage],
  );

  const replaceImage = useCallback(
    async (blockId: string, file: File) => {
      const m = await storeImage(file);
      if (!m) return;
      change((sp) => ({
        ...sp,
        blocks: sp.blocks.map((b) =>
          b.id === blockId && (b.type === "portrait" || b.type === "object") ? { ...b, mediaId: m.id } : b,
        ),
      }));
    },
    [change, storeImage],
  );

  const updateMedia = useCallback(
    async (m: Media) => {
      // Still uploading: the finished row must carry this change too.
      const job = pending.current.get(m.id);
      if (job) job.media = { ...m, status: "uploading" };
      setState((s) => (s.data ? { ...s, data: { ...s.data, media: new Map(s.data.media).set(m.id, m) } } : s));
      try {
        await repo.saveMedia(m, actor!);
        void refreshReasons(m.ownerId);
      } catch (err) {
        setState((s) => ({ ...s, notice: storageMessage(err) }));
      }
    },
    [actor, repo, refreshReasons],
  );

  const saveWork = useCallback(
    async (w: Work, add: boolean) => {
      try {
        await repo.saveWork(w, actor!);
      } catch (err) {
        setState((s) => ({ ...s, notice: err instanceof Error ? err.message : String(err) }));
        return null;
      }
      setState((s) =>
        s.data ? { ...s, data: { ...s.data, works: [...s.data.works.filter((x) => x.id !== w.id), w] } } : s,
      );
      void refreshReasons(w.ownerId);
      if (add) {
        const b: Block = { id: uid("b"), type: "work", workId: w.id };
        change((sp) => ({
          ...sp,
          blocks: [...sp.blocks, withPos(sp, b)],
        }));
        setState((s) => ({ ...s, selected: b.id }));
      }
      return w.id;
    },
    [actor, change, repo, refreshReasons],
  );

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const space = spaceRef.current;
    if (!space) return false;
    const parsed = Space.safeParse(space);
    if (!parsed.success) {
      setState((s) => ({ ...s, status: { kind: "invalid", message: friendly(parsed.error.issues[0]) } }));
      return false;
    }
    await repo.saveSpaceDraft(space.personId, parsed.data, actor!);
    return true;
  }, [actor, repo]);

  const submit = useCallback(async () => {
    try {
      if (!(await flush())) return;
      const outcome = await repo.submitDraft(state.personId!, actor!);
      if (outcome === "published") {
        // Live now. The draft is gone, so the next change starts a new one.
        const at = new Date().toISOString();
        if (spaceRef.current) spaceRef.current = { ...spaceRef.current, state: "published", publishedAt: at };
        setState((s) =>
          s.data
            ? {
                ...s,
                issues: [],
                note: undefined,
                reasons: null,
                data: { ...s.data, space: { ...s.data.space, state: "published", publishedAt: at } },
                status: { kind: "saved", message: "Published. It's live now." },
              }
            : s,
        );
        onPublished();
        return;
      }
      if (spaceRef.current) spaceRef.current = { ...spaceRef.current, state: "in_review" };
      setState((s) =>
        s.data
          ? {
              ...s,
              issues: [],
              note: undefined,
              data: { ...s.data, space: { ...s.data.space, state: "in_review" } },
              status: { kind: "saved", message: "Sent. A curator will look at it. You can keep editing." },
            }
          : s,
      );
      void refreshPending();
    } catch (err) {
      if (err instanceof PublishBlockedError) {
        setState((s) => ({ ...s, mode: "edit", issues: err.issues, selected: err.issues[0]?.blockId ?? s.selected }));
      } else setState((s) => ({ ...s, status: { kind: "error", message: storageMessage(err) } }));
    }
  }, [actor, flush, onPublished, refreshPending, repo, state.personId]);

  const publish = useCallback(async () => {
    try {
      await repo.publishDraft(state.personId!, actor!);
      await refreshPending();
      close();
    } catch (err) {
      if (err instanceof PublishBlockedError) setState((s) => ({ ...s, issues: err.issues }));
      else setState((s) => ({ ...s, notice: err instanceof Error ? err.message : String(err) }));
    }
  }, [actor, close, refreshPending, repo, state.personId]);

  const requestChanges = useCallback(
    async (note: string) => {
      try {
        await repo.requestChanges(state.personId!, actor!, note);
        await refreshPending();
        close();
      } catch (err) {
        setState((s) => ({ ...s, notice: err instanceof Error ? err.message : String(err) }));
      }
    },
    [actor, close, refreshPending, repo, state.personId],
  );

  const discard = useCallback(async () => {
    await repo.discardDraft(state.personId!, actor!);
    close();
  }, [actor, close, repo, state.personId]);

  const api = useMemo<EditorApi>(
    () => ({
      ...state,
      pendingReviews: isStaff(viewer) ? pendingReviews : [],
      canEdit,
      start,
      startReview,
      close,
      setMode: (mode) => setState((s) => ({ ...s, mode, selected: mode === "edit" ? s.selected : null })),
      select: (id) => setState((s) => ({ ...s, selected: id, notice: undefined })),
      updateBlock,
      addBlock,
      removeBlock,
      moveBlock,
      moveBlockTo,
      setPos,
      setPlacement,
      upsertBlock,
      undo,
      redo,
      setGuide: (guide) => setState((s) => ({ ...s, guide, selected: null })),
      savePerson,
      setTheme,
      applyStarter,
      addImages,
      replaceImage,
      uploadImage: storeImage,
      retryUpload: (id) => void runUpload(id),
      updateMedia,
      saveWork,
      submit,
      publish,
      requestChanges,
      discard,
    }),
    [
      state,
      viewer,
      pendingReviews,
      canEdit,
      start,
      startReview,
      close,
      updateBlock,
      addBlock,
      removeBlock,
      moveBlock,
      moveBlockTo,
      setPos,
      setPlacement,
      upsertBlock,
      undo,
      redo,
      savePerson,
      setTheme,
      applyStarter,
      addImages,
      replaceImage,
      storeImage,
      runUpload,
      updateMedia,
      saveWork,
      submit,
      publish,
      requestChanges,
      discard,
    ],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

/** New blocks in a free layout go in the first empty spot. */
function withPos(sp: Space, b: Block): Block {
  if (sp.placement !== "free") return b;
  return { ...b, pos: placeNew(sp.blocks, b) ?? { col: 0, row: 22, w: 4, h: 2 } };
}

/** Schema messages are written for developers. Say what to do instead. */
function friendly(issue: { code: string; message: string; path: PropertyKey[] }): string {
  if (issue.path[0] === "theme") return `Not saved: ${issue.message}`;
  if (issue.code === "too_small") return "Not saved yet: a block is empty.";
  if (issue.code === "too_big") return "Not saved yet: a block is too long.";
  if (issue.path.includes("url")) return "Not saved yet: links must be https and on the allowed list.";
  return `Not saved yet: ${issue.message}`;
}

function storageMessage(err: unknown): string {
  if (import.meta.env.DEV) console.error(err);
  if (err instanceof DOMException && /quota/i.test(err.name + err.message)) {
    return "That didn't save: this browser's storage is full. Remove an image or two and try again.";
  }
  return "That didn't save. Your draft is still here. Try again.";
}

export { blankBlock, uid };
