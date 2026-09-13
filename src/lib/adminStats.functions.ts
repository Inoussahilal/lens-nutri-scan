import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const ADMIN_PASSWORD = "NutriSnapAdmin2004#";

export interface AdminStats {
  total_users: number;
  subscribers: number;
  new_users_30d: number;
  new_users_today: number;
  total_scans: number;
}

export const getAdminStats = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ password: z.string() }).parse(data))
  .handler(async ({ data }): Promise<{ stats: AdminStats | null; error: string | null }> => {
    const expected = process.env["ADMIN_PASSWORD"] || ADMIN_PASSWORD;
    if (data.password !== expected) return { stats: null, error: "unauthorized" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.rpc("app_stats");
    if (error) return { stats: null, error: error.message };

    const row = (Array.isArray(rows) ? rows[0] : rows) as AdminStats | undefined;
    return {
      stats: {
        total_users: Number(row?.total_users ?? 0),
        subscribers: Number(row?.subscribers ?? 0),
        new_users_30d: Number(row?.new_users_30d ?? 0),
        new_users_today: Number(row?.new_users_today ?? 0),
        total_scans: Number(row?.total_scans ?? 0),
      },
      error: null,
    };
  });

/* ---------------- User management (admin only) ---------------- */

export interface AdminUser {
  id: string;
  email: string | null;
  first_name: string;
  last_name: string;
  country: string;
  calorie_goal: number;
  activity_level: string;
  free_scans_used: number;
  is_subscribed: boolean;
  created_at: string;
}

function checkPassword(password: string): boolean {
  return password === (process.env["ADMIN_PASSWORD"] || ADMIN_PASSWORD);
}

function adminEmails(): string[] {
  return (process.env["ADMIN_EMAIL"] || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const listAdminUsers = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ password: z.string() }).parse(data))
  .handler(async ({ data }): Promise<{ users: AdminUser[]; error: string | null }> => {
    if (!checkPassword(data.password)) return { users: [], error: "unauthorized" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) return { users: [], error: error.message };
    const skip = adminEmails();
    const users = (rows ?? []).filter((r) => !skip.includes((r.email ?? "").toLowerCase()));
    return { users: users as AdminUser[], error: null };
  });

export const deleteAdminUser = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ password: z.string(), userId: z.string() }).parse(data))
  .handler(async ({ data }): Promise<{ ok: boolean; error: string | null }> => {
    if (!checkPassword(data.password)) return { ok: false, error: "unauthorized" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("profiles")
      .select("email")
      .eq("id", data.userId)
      .maybeSingle();
    if (row?.email && adminEmails().includes(row.email.toLowerCase())) {
      return { ok: false, error: "forbidden" };
    }
    await supabaseAdmin.from("profiles").delete().eq("id", data.userId);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) return { ok: false, error: error.message };
    return { ok: true, error: null };
  });

export const grantAdminPro = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ password: z.string(), userId: z.string() }).parse(data))
  .handler(async ({ data }): Promise<{ ok: boolean; error: string | null }> => {
    if (!checkPassword(data.password)) return { ok: false, error: "unauthorized" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ is_subscribed: true })
      .eq("id", data.userId);
    if (error) return { ok: false, error: error.message };
    return { ok: true, error: null };
  });

export const purgeTestAccounts = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ password: z.string() }).parse(data))
  .handler(async ({ data }): Promise<{ deleted: number; error: string | null }> => {
    if (!checkPassword(data.password)) return { deleted: 0, error: "unauthorized" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const skip = adminEmails();

    const { data: list, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listErr) return { deleted: 0, error: listErr.message };

    let deleted = 0;
    for (const u of list.users) {
      if (u.email && skip.includes(u.email.toLowerCase())) continue;
      await supabaseAdmin.from("profiles").delete().eq("id", u.id);
      const { error } = await supabaseAdmin.auth.admin.deleteUser(u.id);
      if (!error) deleted += 1;
    }

    // Remove any orphan profile rows left behind.
    let orphans = supabaseAdmin.from("profiles").delete().not("id", "is", null);
    if (skip.length) orphans = orphans.not("email", "in", `(${skip.join(",")})`);
    await orphans;

    return { deleted, error: null };
  });
