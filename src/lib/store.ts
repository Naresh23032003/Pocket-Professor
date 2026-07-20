// App-level state: auth session + today's data, refreshed on focus.
import { create } from "zustand";
import { fetchTodayData, type TodayData } from "./api";
import { buildDailyQueue, type DailyQueue } from "./queue";

interface AppState {
  userId: string | null;
  today: TodayData | null;
  queue: DailyQueue | null;
  loading: boolean;
  sessionDoneToday: boolean;
  setUserId: (id: string | null) => void;
  refresh: () => Promise<void>;
  markSessionDone: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  userId: null,
  today: null,
  queue: null,
  loading: false,
  sessionDoneToday: false,

  setUserId: (id) => {
    set({ userId: id });
    if (!id) set({ today: null, queue: null, sessionDoneToday: false });
  },

  refresh: async () => {
    const { userId } = get();
    if (!userId) return;
    set({ loading: true });
    try {
      const today = await fetchTodayData(userId);
      const queue = buildDailyQueue(
        today.cards,
        today.states,
        today.tracks,
        today.profile,
        today.newSeenToday,
      );
      const todayIso = new Date().toISOString().slice(0, 10);
      set({
        today,
        queue,
        // Done = studied today and nothing left due.
        sessionDoneToday:
          today.studyDaysThisWeek.has(todayIso) && queue.cards.length === 0,
      });
    } catch (err) {
      // Keep the last good data; screens surface their own failure states.
      console.warn("refresh failed", err);
    } finally {
      set({ loading: false });
    }
  },

  markSessionDone: () => set({ sessionDoneToday: true }),
}));
