// Calm notifications (spec §7). Hard rules, in code, so they can't drift:
// - At most ONE local notification per day, at the user's chosen time.
// - Nothing scheduled if today's session is already done.
// - Auto-quiet after 5 ignored dailies → weekly digest, announced in-app.
// - Permission is requested in context (after first session), never at onboarding.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { notificationBody, reminderTitle, weeklyDigestBody } from "./pip";
import { supabase } from "./supabase";
import type { Profile } from "./types";

const IGNORED_KEY = "pp.notifications.ignoredCount";
const AUTO_QUIETED_KEY = "pp.notifications.autoQuieted";
export const AUTO_QUIET_THRESHOLD = 5;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false, // badge nagging is opt-in only (spec §7.5)
  }),
});

/** Call after the user's FIRST completed session, from the done screen. */
export async function requestPermissionInContext(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}

/**
 * Recompute the single scheduled reminder. Call on app close/background and
 * after session completion (with dueCount 0 → cancels for today).
 */
export async function rescheduleReminder(
  profile: Profile,
  dueCount: number,
  estimatedMinutes: number,
  sessionDoneToday: boolean,
): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();

  if (!profile.notification_time || profile.notification_mode === "off") return;
  const [hour, minute] = profile.notification_time.split(":").map(Number);

  if (profile.notification_mode === "weekly_digest") {
    if (dueCount === 0) return;
    await Notifications.scheduleNotificationAsync({
      content: { title: "Pocket Professor", body: weeklyDigestBody(dueCount) },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 2, // Monday
        hour,
        minute,
      },
    });
    return;
  }

  // Daily mode: skip entirely if today's session is done and nothing is due.
  if (sessionDoneToday || dueCount === 0) return;

  const now = new Date();
  const fireAt = new Date(now);
  fireAt.setHours(hour, minute, 0, 0);
  if (fireAt <= now) fireAt.setDate(fireAt.getDate() + 1);

  const dayOfYear = Math.floor(
    (fireAt.getTime() - new Date(fireAt.getFullYear(), 0, 0).getTime()) / 86_400_000,
  );

  await Notifications.scheduleNotificationAsync({
    content: {
      title: reminderTitle(dayOfYear),
      body: notificationBody(dueCount, estimatedMinutes),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireAt,
    },
  });
}

/** Session completed today → reset the ignored counter, cancel today's ping. */
export async function onSessionCompleted(): Promise<void> {
  await AsyncStorage.setItem(IGNORED_KEY, "0");
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/**
 * Call on app open when yesterday had a reminder but no session. After 5
 * consecutive ignores, drop to weekly digest — and tell the user in-app.
 * Returns true when auto-quieting just happened (show pip.autoQuietedNotice).
 */
export async function recordIgnoredReminder(profile: Profile): Promise<boolean> {
  if (profile.notification_mode !== "daily") return false;
  const count = Number((await AsyncStorage.getItem(IGNORED_KEY)) ?? "0") + 1;
  await AsyncStorage.setItem(IGNORED_KEY, String(count));
  if (count < AUTO_QUIET_THRESHOLD) return false;

  await supabase
    .from("profiles")
    .update({ notification_mode: "weekly_digest" })
    .eq("id", profile.id);
  await AsyncStorage.setItem(IGNORED_KEY, "0");
  await AsyncStorage.setItem(AUTO_QUIETED_KEY, "1");
  return true;
}

/** One-shot flag so the in-app notice shows exactly once. */
export async function consumeAutoQuietedNotice(): Promise<boolean> {
  const flagged = (await AsyncStorage.getItem(AUTO_QUIETED_KEY)) === "1";
  if (flagged) await AsyncStorage.removeItem(AUTO_QUIETED_KEY);
  return flagged;
}
