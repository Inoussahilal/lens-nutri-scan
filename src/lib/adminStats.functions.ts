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
