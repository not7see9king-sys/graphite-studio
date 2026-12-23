import type { CalendarEvent } from './types';

const CALENDAR_STORAGE_KEY = 'graphite_calendar_events_v1';
const CALENDAR_SYNC_META_KEY = 'graphite_calendar_sync_meta_v1';

export interface CalendarSyncMeta {
  icsUrl: string;
  lastSyncedAt: string | null;
  googleConnected: boolean;
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function loadCalendarEvents(): CalendarEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CalendarEvent[]) : [];
  } catch {
    return [];
  }
}

export function persistCalendarEvents(events: CalendarEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(events));
  } catch {
    // ignore storage quota
  }
}

export function loadCalendarSyncMeta(): CalendarSyncMeta {
  if (typeof window === 'undefined') {
    return { icsUrl: '', lastSyncedAt: null, googleConnected: false };
  }
  try {
    const raw = window.localStorage.getItem(CALENDAR_SYNC_META_KEY);
    if (!raw) return { icsUrl: '', lastSyncedAt: null, googleConnected: false };
    const parsed = JSON.parse(raw) as Partial<CalendarSyncMeta>;
    return {
      icsUrl: String(parsed.icsUrl || ''),
      lastSyncedAt: parsed.lastSyncedAt ?? null,
      googleConnected: Boolean(parsed.googleConnected),
    };
  } catch {
    return { icsUrl: '', lastSyncedAt: null, googleConnected: false };
  }
}

export function persistCalendarSyncMeta(meta: CalendarSyncMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CALENDAR_SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

function parseIcsDateTime(raw: string): { date: string; time?: string } | null {
  const cleaned = raw.trim().replace(/^.*:/, '');
  const m = cleaned.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  const time = m[4] && m[5] ? `${m[4]}:${m[5]}` : undefined;
  return { date, time };
}

/**
 * Parses standard RFC 5545 iCalendar (.ics) files exported from Google Calendar,
 * Apple Calendar, Outlook, Thunderbird, or Nextcloud.
 */
export function parseIcsCalendar(icsText: string, source: 'ics' | 'google' = 'ics'): CalendarEvent[] {
  // Unfold folded lines per RFC 5545 (CRLF/LF followed by space or tab)
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const events: CalendarEvent[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i].split(/END:VEVENT/i)[0] || '';
    const lines = block.split(/\r?\n/);
    let summary = '';
    let description = '';
    let dtStartRaw = '';
    let dtEndRaw = '';
    let uid = '';

    for (const line of lines) {
      if (/^SUMMARY/i.test(line)) summary = line.replace(/^SUMMARY[^:]*:/i, '').trim();
      else if (/^DESCRIPTION/i.test(line)) description = line.replace(/^DESCRIPTION[^:]*:/i, '').replace(/\\n/g, '\n').trim();
      else if (/^DTSTART/i.test(line)) dtStartRaw = line.replace(/^DTSTART[^:]*:/i, '').trim();
      else if (/^DTEND/i.test(line)) dtEndRaw = line.replace(/^DTEND[^:]*:/i, '').trim();
      else if (/^UID/i.test(line)) uid = line.replace(/^UID[^:]*:/i, '').trim();
    }

    const start = parseIcsDateTime(dtStartRaw);
    if (!start || !summary) continue;
    const end = dtEndRaw ? parseIcsDateTime(dtEndRaw) : null;

    events.push({
      id: uid ? `ics_${uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28)}` : `ics_${Date.now().toString(36)}_${i}`,
      title: summary.replace(/\\,/g, ',').replace(/\\;/g, ';'),
      date: start.date,
      startTime: start.time,
      endTime: end?.time,
      category: 'synced',
      notes: description.slice(0, 500),
      source,
    });
  }

  return events;
}

/**
 * Generates a valid RFC 5545 .ics calendar file for importing into Google Calendar,
 * Apple Calendar, Thunderbird, or Outlook.
 */
export function exportEventsToIcs(events: CalendarEvent[], calName = 'Graphite Studio Schedule'): string {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Graphite Studio//Calendar 1.0//EN',
    `X-WR-CALNAME:${esc(calName)}`,
  ];

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  for (const ev of events) {
    const compactDate = ev.date.replace(/-/g, '');
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@graphite.studio`);
    lines.push(`DTSTAMP:${stamp}`);
    if (ev.startTime) {
      const st = ev.startTime.replace(':', '') + '00';
      lines.push(`DTSTART:${compactDate}T${st}`);
      if (ev.endTime) {
        const et = ev.endTime.replace(':', '') + '00';
        lines.push(`DTEND:${compactDate}T${et}`);
      }
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compactDate}`);
    }
    lines.push(`SUMMARY:${esc(ev.title)}`);
    if (ev.notes) lines.push(`DESCRIPTION:${esc(ev.notes)}`);
    lines.push(`CATEGORIES:${ev.category.toUpperCase()}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function formatScheduleBrief(events: CalendarEvent[], daysAhead = 30): string {
  const today = toIsoDate(new Date());
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() + daysAhead);
  const cutoff = toIsoDate(cutoffDate);

  const upcoming = [...events]
    .filter((e) => e.date >= today && e.date <= cutoff)
    .sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')));

  if (upcoming.length === 0) {
    return `[CALENDAR SCHEDULE - Next ${daysAhead} days]\nNo upcoming events scheduled.`;
  }

  const rows = upcoming.map((e) => {
    const timePart = e.startTime ? ` ${e.startTime}${e.endTime ? `-${e.endTime}` : ''}` : ' (All day)';
    const donePart = e.completed ? ' [DONE]' : '';
    const notesPart = e.notes ? ` - ${e.notes.slice(0, 120)}` : '';
    return `- ${e.date}${timePart} [${e.category.toUpperCase()}]${donePart} ${e.title}${notesPart}`;
  });
  return `[CALENDAR SCHEDULE - ${upcoming.length} upcoming event(s) in next ${daysAhead} days]\n${rows.join('\n')}`;
}
