// Slice: calendar. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { getPlatformAdapter } from '@/adapters';
import { loadCalendarEvents, loadCalendarSyncMeta, parseIcsCalendar, persistCalendarEvents, persistCalendarSyncMeta } from '@/engine/calendarEngine';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createCalendarSlice = (set: Set, get: Get): Partial<StudioState> => ({
  calendarEvents: loadCalendarEvents(),
  calendarSyncMeta: loadCalendarSyncMeta(),
  addCalendarEvent: (ev) => {
    const id = `cal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    set((s) => {
      s.calendarEvents.push({ ...ev, id });
      persistCalendarEvents(s.calendarEvents);
    });
    get().showToast(`Scheduled "${ev.title}" on ${ev.date}.`);
    return id;
  },
  updateCalendarEvent: (eventId, patch) =>
    set((s) => {
      const found = s.calendarEvents.find((e) => e.id === eventId);
      if (found) {
        Object.assign(found, patch);
        persistCalendarEvents(s.calendarEvents);
      }
    }),
  deleteCalendarEvent: (eventId) =>
    set((s) => {
      s.calendarEvents = s.calendarEvents.filter((e) => e.id !== eventId);
      persistCalendarEvents(s.calendarEvents);
    }),
  importCalendarEvents: (incoming) => {
    let added = 0;
    set((s) => {
      const existingIds = new Set(s.calendarEvents.map((e) => e.id));
      for (const ev of incoming) {
        if (!existingIds.has(ev.id)) {
          s.calendarEvents.push(ev);
          existingIds.add(ev.id);
          added += 1;
        }
      }
      persistCalendarEvents(s.calendarEvents);
    });
    get().showToast(`Imported ${added} calendar event(s).`);
  },
  syncCalendarFromIcsUrl: async (icsUrl) => {
    const cleanUrl = icsUrl.trim();
    if (!cleanUrl) return 0;
    try {
      const raw = await getPlatformAdapter().fetchWebPage(cleanUrl);
      const parsed = parseIcsCalendar(raw, cleanUrl.includes('google.com') ? 'google' : 'ics');
      if (parsed.length === 0) {
        get().showToast('Fetched URL, but no VEVENT entries were found in the .ics feed.');
        return 0;
      }
      let added = 0;
      set((s) => {
        const existingIds = new Set(s.calendarEvents.map((e) => e.id));
        for (const ev of parsed) {
          if (!existingIds.has(ev.id)) {
            s.calendarEvents.push(ev);
            existingIds.add(ev.id);
            added += 1;
          }
        }
        persistCalendarEvents(s.calendarEvents);
        s.calendarSyncMeta = {
          icsUrl: cleanUrl,
          lastSyncedAt: new Date().toISOString(),
          googleConnected: cleanUrl.includes('google.com') || s.calendarSyncMeta.googleConnected,
        };
        persistCalendarSyncMeta(s.calendarSyncMeta);
      });
      get().showToast(`Synced calendar feed (${parsed.length} total, ${added} new events).`);
      return parsed.length;
    } catch (err) {
      get().showToast(err instanceof Error ? `Calendar sync failed: ${err.message}` : 'Calendar sync failed.');
      return 0;
    }
  },
});
