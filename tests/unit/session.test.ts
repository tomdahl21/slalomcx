import { describe, expect, it } from "vitest";
import { viewerFromSession } from "@/lib/auth/session";

describe("viewerFromSession", () => {
  it("treats an account with no invite as a visitor", () => {
    expect(viewerFromSession(null, [])).toEqual({ kind: "anonymous" });
    expect(viewerFromSession(null, ["member"])).toEqual({ kind: "anonymous" });
    expect(viewerFromSession("p02", [])).toEqual({ kind: "anonymous" });
  });
  it("picks the strongest role", () => {
    expect(viewerFromSession("p02", ["member"])).toEqual({ kind: "member", personId: "p02" });
    expect(viewerFromSession("p02", ["trusted", "member"])).toEqual({ kind: "member", personId: "p02" });
    expect(viewerFromSession("p19", ["member", "curator"])).toEqual({ kind: "curator", personId: "p19" });
    expect(viewerFromSession("p11", ["curator", "admin", "member"])).toEqual({ kind: "admin", personId: "p11" });
  });
});
