import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useStore } from "@/lib/store";

/** Keeps the signed-in user's profile mirrored in the cloud. */
export function useProfileSync() {
  const { user } = useAuth();
  const { hydrated, profile } = useStore();

  useEffect(() => {
    if (!user || !hydrated) return;
    const timer = setTimeout(() => {
      void supabase.from("profiles").upsert(
        {
          id: user.id,
          email: user.email ?? null,
          first_name: profile.firstName || "",
          last_name: profile.lastName || "",
          country: profile.country || "",
          calorie_goal: profile.calorieGoal || 2000,
          activity_level: profile.activityLevel || "moderate",
          free_scans_used: profile.freeScansUsed || 0,
          is_subscribed: !!profile.isSubscribed,
        },
        { onConflict: "id" },
      );
    }, 400);
    return () => clearTimeout(timer);
  }, [
    user,
    hydrated,
    profile.firstName,
    profile.lastName,
    profile.country,
    profile.calorieGoal,
    profile.activityLevel,
    profile.freeScansUsed,
    profile.isSubscribed,
  ]);
}
