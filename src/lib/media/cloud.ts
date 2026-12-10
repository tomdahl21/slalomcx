/** Media for this build: Lovable Cloud storage when signing in with it, otherwise kept in the browser. */
import { authMode } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { setSigner } from "./signed";
import { cloudMedia } from "./store";

export const cloud = authMode === "cloud" ? cloudMedia(backend) : null;
setSigner(cloud?.sign ?? null);
