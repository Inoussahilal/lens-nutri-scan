import { expect, mock, test } from "bun:test";

let isAdmin = false;
let writes = 0;
mock.module("react", () => ({ useEffect: (effect) => effect() }));
mock.module("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "customer", email: "customer@example.test" } }) }));
mock.module("@/lib/store", () => ({ useStore: () => ({ hydrated: true, isAdmin, profile: {} }) }));
mock.module("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ upsert: () => { writes++; return Promise.resolve({ error: null }); } }) },
}));
const { useProfileSync } = await import("../lib/useProfileSync");

test("admin mode never writes a profile into a cached customer account", () => {
  const timer = mock(() => 1);
  const original = globalThis.setTimeout;
  globalThis.setTimeout = timer;
  try {
    isAdmin = true;
    useProfileSync();
    expect(timer).not.toHaveBeenCalled();
    expect(writes).toBe(0);
  } finally { globalThis.setTimeout = original; }
});

test("regular customer profile sync remains enabled", () => {
  const original = globalThis.setTimeout;
  globalThis.setTimeout = (callback) => { callback(); return 1; };
  try {
    isAdmin = false;
    useProfileSync();
    expect(writes).toBe(1);
  } finally { globalThis.setTimeout = original; }
});