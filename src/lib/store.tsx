import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isAdminLogged, registerUserSignup } from "@/utils/promoCodes";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export type MealType = "breakfast" | "lunch" | "dinner" | "snacks";

export interface FoodEntry {
  id: string;
  foodName: string;
  emoji: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  serving_size: string;
  meal: MealType;
  loggedAt: number;
}

export interface Goals {
  calories: number;
  protein_pct: number;
  carbs_pct: number;
  fat_pct: number;
  name: string;
  weight_kg: number;
  weight_goal_kg: number;
}

export type ActivityLevel = "sedentary" | "moderate" | "active" | "very_active";

export interface Profile {
  onboarded: boolean;
  firstName: string;
  lastName: string;
  calorieGoal: number;
  activityLevel: ActivityLevel;
  country: string;
  freeScansUsed: number;
  isSubscribed: boolean;
}

interface StoreState {
  entries: FoodEntry[];
  goals: Goals;
  addEntry: (e: Omit<FoodEntry, "id" | "loggedAt"> & { loggedAt?: number }) => void;
  deleteEntry: (id: string) => void;
  setGoals: (g: Partial<Goals>) => void;
  streak: number;
  bestStreak: number;
  loggedDays: Set<string>;
  startDate: number;
  hydrated: boolean;
  profile: Profile;
  setProfile: (p: Partial<Profile>) => void;
  completeOnboarding: (p: { firstName: string; lastName: string; calorieGoal: number; activityLevel: ActivityLevel; country: string }) => void;
  freeScansLeft: number;
  isPaywalled: boolean;
  registerScan: () => void;
  isAdmin: boolean;
}

const StoreCtx = createContext<StoreState | null>(null);

const STORAGE_KEY = "nutrilens.v2";
const PROFILE_KEY = "nutrilens.profile.v1";
const CURRENT_UID_KEY = "nutrilens.current_uid";

export interface OnboardingPayload {
  firstName: string;
  lastName: string;
  calorieGoal: number;
  activityLevel: ActivityLevel;
  country: string;
}

/** Set just before a signup so the store can apply it once the new user is hydrated. */
let pendingOnboarding: OnboardingPayload | null = null;
export function setPendingOnboarding(p: OnboardingPayload | null) {
  pendingOnboarding = p;
}

/** Wipes every per-user key so accounts never share data. Admin keys are kept. */
function clearLocalUserData() {
  const keys = [
    STORAGE_KEY,
    PROFILE_KEY,
    "nutrilens_is_subscribed",
    "nutrilens_meal_plan",
    "nutrilens_user_key",
    "nutrilens_promo_code",
    "nutrilens_promo_influencer",
    "nutrilens_promo_applied",
    "nutrilens_promo_used",
    "nutrilens_promo_date",
  ];
  try {
    for (const k of keys) localStorage.removeItem(k);
  } catch {}
}


export const FREE_SCANS = 10;

const defaultProfile: Profile = {
  onboarded: false,
  firstName: "",
  lastName: "",
  calorieGoal: 2500,
  activityLevel: "moderate",
  country: "",
  freeScansUsed: 0,
  isSubscribed: false,
};

const defaultGoals: Goals = {
  calories: 2500,
  protein_pct: 30,
  carbs_pct: 45,
  fat_pct: 25,
  name: "Alex",
  weight_kg: 78,
  weight_goal_kg: 72,
};


export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function computeStreak(days: Set<string>): number {
  let streak = 0;
  const now = new Date();
  const todayKey = dayKey(now.getTime());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const startedToday = days.has(todayKey);
  // start from today if logged today, else yesterday
  const startOffset = startedToday ? 0 : 1;
  for (let i = startOffset; i < 400; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    if (days.has(dayKey(d.getTime()))) streak++;
    else break;
  }
  return streak;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [goals, setGoalsState] = useState<Goals>(defaultGoals);
  const [bestStreak, setBestStreakState] = useState(0);
  const [startDate, setStartDate] = useState<number>(0);
  const [hydrated, setHydrated] = useState(false);
  const [profile, setProfileState] = useState<Profile>(defaultProfile);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const sync = () => setIsAdmin(isAdminLogged());
    sync();
    window.addEventListener("nutrilens-admin-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("nutrilens-admin-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const { user, authReady } = useAuth();
  const uid = user?.id ?? null;

  useEffect(() => {
    if (!authReady && !isAdmin) return;
    let cancelled = false;
    setHydrated(false);

    // A different account (or a sign-out) must never inherit the previous data.
    try {
      const prev = localStorage.getItem(CURRENT_UID_KEY);
      if (!isAdmin && prev !== (uid ?? "")) {
        clearLocalUserData();
        localStorage.setItem(CURRENT_UID_KEY, uid ?? "");
      }
    } catch {}

    let base: Profile = { ...defaultProfile };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setEntries(Array.isArray(parsed.entries) ? parsed.entries : []);
        setGoalsState(parsed.goals ? { ...defaultGoals, ...parsed.goals } : defaultGoals);
        setBestStreakState(typeof parsed.bestStreak === "number" ? parsed.bestStreak : 0);
        setStartDate(typeof parsed.startDate === "number" ? parsed.startDate : Date.now());
      } else {
        setEntries([]);
        setGoalsState(defaultGoals);
        setBestStreakState(0);
        setStartDate(Date.now());
      }
    } catch {}
    try {
      const rawP = localStorage.getItem(PROFILE_KEY);
      base = rawP ? { ...defaultProfile, ...JSON.parse(rawP) } : { ...defaultProfile };
      if (localStorage.getItem("nutrilens_is_subscribed") === "true") base.isSubscribed = true;
      if (isAdminLogged()) {
        if (!base.firstName) base.firstName = "Hilal";
        if (!base.lastName) base.lastName = "INOUSSA";
        if (!base.calorieGoal) base.calorieGoal = 2500;
        if (!base.activityLevel) base.activityLevel = "active";
        base.onboarded = true;
      }
    } catch {}

    if (!uid || isAdmin) {
      setProfileState(base);
      setHydrated(true);
      return;
    }

    // Signed in: the cloud profile is the source of truth for this account.
    supabase
      .from("profiles")
      .select("*")
      .eq("id", uid)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        if (data && (data.first_name || data.country)) {
          base = {
            ...base,
            onboarded: true,
            firstName: data.first_name || "",
            lastName: data.last_name || "",
            country: data.country || "",
            calorieGoal: data.calorie_goal || base.calorieGoal,
            activityLevel: (data.activity_level as ActivityLevel) || base.activityLevel,
            freeScansUsed: data.free_scans_used ?? 0,
            isSubscribed: !!data.is_subscribed || base.isSubscribed,
          };
        } else if (pendingOnboarding) {
          const p = pendingOnboarding;
          pendingOnboarding = null;
          base = { ...base, ...p, onboarded: true };
          setGoalsState((g) => ({ ...g, name: p.firstName, calories: p.calorieGoal }));
          registerUserSignup();
        } else {
          base = { ...defaultProfile };
        }
        setProfileState(base);
        setHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, isAdmin]);



  // If admin logs in after hydration, ensure the admin profile is onboarded
  useEffect(() => {
    if (!hydrated || !isAdmin) return;
    setProfileState((prev) =>
      prev.onboarded
        ? prev
        : {
            ...prev,
            firstName: prev.firstName || "Hilal",
            lastName: prev.lastName || "INOUSSA",
            calorieGoal: prev.calorieGoal || 2500,
            activityLevel: prev.activityLevel || "active",
            onboarded: true,
          },
    );
  }, [hydrated, isAdmin]);

  // Recompute best streak whenever entries change
  useEffect(() => {
    if (!hydrated) return;
    const days = new Set(entries.map((e) => dayKey(e.loggedAt)));
    const current = computeStreak(days);
    setBestStreakState((prev) => Math.max(prev, current));
  }, [entries, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ entries, goals, bestStreak, startDate: startDate || Date.now() }),
      );
    } catch {}
  }, [entries, goals, bestStreak, startDate, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch {}
  }, [profile, hydrated]);

  const value = useMemo<StoreState>(() => {
    // Admins always get a complete, unlimited profile.
    const effProfile: Profile = isAdmin
      ? {
          ...profile,
          onboarded: true,
          firstName: profile.firstName || "Hilal",
          lastName: profile.lastName || "INOUSSA",
          calorieGoal: profile.calorieGoal || 2500,
          isSubscribed: true,
          freeScansUsed: 0,
        }
      : profile;
    const loggedDays = new Set(entries.map((e) => dayKey(e.loggedAt)));
    const freeScansLeft = Math.max(0, FREE_SCANS - (effProfile.freeScansUsed || 0));
    const isPaywalled = effProfile.onboarded && !effProfile.isSubscribed && !isAdmin && freeScansLeft <= 0;

    // Profile is the source of truth for the user's name and calorie goal
    const mergedGoals: Goals = effProfile.onboarded
      ? { ...goals, name: effProfile.firstName || goals.name, calories: effProfile.calorieGoal }
      : goals;


    return {
      entries,
      goals: mergedGoals,
      addEntry: (e) =>
        setEntries((prev) => [
          ...prev,
          { ...e, id: crypto.randomUUID(), loggedAt: e.loggedAt ?? Date.now() },
        ]),
      deleteEntry: (id) => setEntries((prev) => prev.filter((x) => x.id !== id)),
      setGoals: (g) => {
        setGoalsState((prev) => ({ ...prev, ...g }));
        setProfileState((prev) => ({
          ...prev,
          ...(g.name !== undefined ? { firstName: g.name } : {}),
          ...(g.calories !== undefined ? { calorieGoal: g.calories } : {}),
        }));
      },
      streak: computeStreak(loggedDays),
      bestStreak,
      loggedDays,
      startDate: startDate || Date.now(),
      hydrated,
      profile: effProfile,

      setProfile: (p) => setProfileState((prev) => ({ ...prev, ...p })),
      completeOnboarding: (p) => {
        setProfileState((prev) => ({
          ...prev,
          ...p,
          onboarded: true,
        }));
        setGoalsState((prev) => ({ ...prev, name: p.firstName, calories: p.calorieGoal }));
        setStartDate((prev) => prev || Date.now());
        registerUserSignup();
      },

      freeScansLeft,
      isPaywalled,
      isAdmin,
      registerScan: () =>
        setProfileState((prev) => ({ ...prev, freeScansUsed: (prev.freeScansUsed || 0) + 1 })),
    };
  }, [entries, goals, bestStreak, startDate, hydrated, profile, isAdmin]);


  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

export function todayTotals(entries: FoodEntry[]) {
  const key = dayKey(Date.now());
  const today = entries.filter((e) => dayKey(e.loggedAt) === key);
  return today.reduce(
    (acc, e) => ({
      calories: acc.calories + e.calories,
      protein_g: acc.protein_g + e.protein_g,
      carbs_g: acc.carbs_g + e.carbs_g,
      fat_g: acc.fat_g + e.fat_g,
      count: acc.count + 1,
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, count: 0 },
  );
}
