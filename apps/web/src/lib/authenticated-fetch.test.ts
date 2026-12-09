import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticatedFetch } from "./authenticated-fetch";

const mocks = vi.hoisted(() => ({
  getFirebaseAuth: vi.fn(),
}));

vi.mock("@/lib/firebase", () => ({
  getFirebaseAuth: mocks.getFirebaseAuth,
}));

describe("authenticatedFetch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null)));
  });

  it("adds the current Firebase ID token as a bearer header", async () => {
    const user = { getIdToken: vi.fn().mockResolvedValue("id-token") };
    const auth = {
      authStateReady: vi.fn().mockResolvedValue(undefined),
      currentUser: user,
    };
    mocks.getFirebaseAuth.mockReturnValue(auth);

    await authenticatedFetch("http://localhost:3001/profile", {
      headers: { "Content-Type": "application/json" },
    });

    const fetchCall = vi.mocked(fetch).mock.calls[0];
    expect(fetchCall?.[0]).toBe("http://localhost:3001/profile");
    const headers = new Headers(fetchCall?.[1]?.headers);
    expect(headers.get("Authorization")).toBe("Bearer id-token");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(auth.authStateReady).toHaveBeenCalledOnce();
  });

  it("rejects requests when there is no signed-in Firebase user", async () => {
    mocks.getFirebaseAuth.mockReturnValue({
      authStateReady: vi.fn().mockResolvedValue(undefined),
      currentUser: null,
    });

    await expect(authenticatedFetch("/profile")).rejects.toThrow(
      "Authentication is required for this request",
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});
