import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useStore } from "@/lib/store";

/** Keeps the signed-in user's profile mirrored in the cloud. */
export function useProfileSync() {
  const { user } = useAuth();
  const userId = user?.id;
  const email = user?.email;
  const { hydrated, profile, isAdmin } = useStore();

  useEffect(() => {
    if (isAdmin || !userId || !hydrated) return;
    const timer = setTimeout(() => {
      supabase.from("profiles").upsert(
        {
          id: userId,
          email: email ?? null,
          first_name: profile.firstName || "",
          last_name: profile.lastName || "",
          country: profile.country || "",
          calorie_goal: profile.calorieGoal || 2000,
          activity_level: profile.activityLevel || "moderate",
          free_scans_used: profile.freeScansUsed || 0,
          is_subscribed: !!profile.isSubscribed,
        },
        { onConflict: "id" },
      ).then(({ error }) => {
        if (error) console.error("profile sync failed", error.message);
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [
    userId,
    email,
    hydrated,
    isAdmin,
    profile.firstName,
    profile.lastName,
    profile.country,
    profile.calorieGoal,
    profile.activityLevel,
    profile.freeScansUsed,
    profile.isSubscribed,
  ]);
}
