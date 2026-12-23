import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Download,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { pickStudioFile } from '@/adapters';
import { exportEventsToIcs, parseIcsCalendar, toIsoDate } from '@/engine/calendarEngine';
import type { CalendarEvent } from '@/engine/types';
import { useStudioStore } from '@/store/useStudioStore';

const CATEGORY_STYLE: Record<CalendarEvent['category'], { label: string; dot: string; chip: string }> = {
  writing: { label: 'Writing Sprint', dot: 'bg-sky-400', chip: 'border-sky-500/40 bg-sky-500/15 text-sky-200' },
  deadline: { label: 'Deadline', dot: 'bg-rose-400', chip: 'border-rose-500/40 bg-rose-500/15 text-rose-200' },
  meeting: { label: 'Meeting', dot: 'bg-purple-400', chip: 'border-purple-500/40 bg-purple-500/15 text-purple-200' },
  personal: { label: 'Personal', dot: 'bg-emerald-400', chip: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200' },
  synced: { label: 'Synced', dot: 'bg-amber-400', chip: 'border-amber-500/40 bg-amber-500/15 text-amber-200' },
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function buildMonthGrid(year: number, monthIndex: number): Array<{ date: string; day: number; inMonth: boolean }> {
  const firstOfMonth = new Date(year, monthIndex, 1);
  // Monday = 0 ... Sunday = 6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const startDate = new Date(year, monthIndex, 1 - startOffset);
  const cells: Array<{ date: string; day: number; inMonth: boolean }> = [];

  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    cells.push({
      date: toIsoDate(d),
      day: d.getDate(),
      inMonth: d.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function CalendarModal() {
  const events = useStudioStore((s) => s.calendarEvents);
  const syncMeta = useStudioStore((s) => s.calendarSyncMeta);
  const addCalendarEvent = useStudioStore((s) => s.addCalendarEvent);
  const updateCalendarEvent = useStudioStore((s) => s.updateCalendarEvent);
  const deleteCalendarEvent = useStudioStore((s) => s.deleteCalendarEvent);
  const importCalendarEvents = useStudioStore((s) => s.importCalendarEvents);
  const syncCalendarFromIcsUrl = useStudioStore((s) => s.syncCalendarFromIcsUrl);
  const addNode = useStudioStore((s) => s.addNode);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [now, setNow] = useState(() => new Date());
  const todayIso = toIsoDate(now);
  const [viewYear, setViewYear] = useState(() => now.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const [newTitle, setNewTitle] = useState('');
  const [newStart, setNewStart] = useState('09:00');
  const [newEnd, setNewEnd] = useState('10:00');
  const [newCategory, setNewCategory] = useState<CalendarEvent['category']>('writing');
  const [newNotes, setNewNotes] = useState('');
  const [icsUrlInput, setIcsUrlInput] = useState(syncMeta.icsUrl || '');
  const [syncing, setSyncing] = useState(false);
  const icsFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setActiveModal]);

  const monthGrid = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
    }
    return map;
  }, [events]);

  const dayEvents = eventsByDate.get(selectedDate) ?? [];

  const handleShiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleJumpToday = () => {
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDate(toIsoDate(t));
  };

  const handleAddEvent = () => {
    const title = newTitle.trim();
    if (!title) return;
    addCalendarEvent({
      title,
      date: selectedDate,
      startTime: newStart || undefined,
      endTime: newEnd || undefined,
      category: newCategory,
      notes: newNotes.trim() || undefined,
      source: 'local',
    });
    setNewTitle('');
    setNewNotes('');
  };

  const handleImportIcsFile = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((raw) => {
      const parsed = parseIcsCalendar(raw, 'ics');
      if (parsed.length === 0) {
        showToast('No VEVENT entries found in that .ics file.');
        return;
      }
      importCalendarEvents(parsed);
    });
  };

  const handleExportIcs = () => {
    const content = exportEventsToIcs(events);
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'graphite-studio-calendar.ics';
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${events.length} calendar event(s) to .ics.`);
  };

  const handleSyncFeed = async () => {
    const u = icsUrlInput.trim();
    if (!u) {
      showToast('Paste a Google Calendar / Apple / Nextcloud secret .ics URL first, or use standalone mode.');
      return;
    }
    setSyncing(true);
    try {
      await syncCalendarFromIcsUrl(u);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header with Live Clock */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/90 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/35 bg-sky-500/15 text-sky-300">
              <CalendarIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">Studio Calendar &amp; Writing Schedule</h2>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                <span className="font-mono text-slate-200">{now.toLocaleTimeString()}</span>
                <span>·</span>
                <span>
                  {now.toLocaleDateString(undefined, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                addNode('calendarNode');
                setActiveModal(null);
                showToast('Added live Calendar & Schedule node to canvas.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Calendar Node
            </button>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Body: Left Monthly Grid + Right Day Agenda */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Calendar Month Grid */}
          <div className="border-b border-slate-800 p-4 lg:col-span-7 lg:border-b-0 lg:border-r">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">{monthLabel}</h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleShiftMonth(-1)}
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleShiftMonth(1)}
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1">
              {monthGrid.map((cell) => {
                const cellEvents = eventsByDate.get(cell.date) ?? [];
                const isToday = cell.date === todayIso;
                const isSelected = cell.date === selectedDate;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date)}
                    className={`flex min-h-[66px] flex-col items-start justify-between rounded-xl border p-1.5 text-left transition-colors ${
                      isSelected
                        ? 'border-sky-400 bg-sky-500/20'
                        : isToday
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : cell.inMonth
                        ? 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                        : 'border-slate-900 bg-slate-950/30 opacity-45 hover:opacity-75'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        isToday ? 'text-emerald-300' : isSelected ? 'text-sky-200' : 'text-slate-200'
                      }`}
                    >
                      {cell.day}
                    </span>
                    <div className="flex w-full flex-col gap-0.5 overflow-hidden">
                      {cellEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className={`truncate rounded px-1 py-0.5 text-[9px] font-medium ${
                            CATEGORY_STYLE[ev.category].chip
                          } ${ev.completed ? 'line-through opacity-50' : ''}`}
                        >
                          {ev.title}
                        </div>
                      ))}
                      {cellEvents.length > 2 && (
                        <span className="text-[9px] text-slate-400">+{cellEvents.length - 2} more</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Offline & External Calendar Sync Strip */}
            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-200">Calendar Sync (Optional - Works 100% Offline)</div>
                  <div className="text-[11px] text-slate-400">
                    Import/Export `.ics` for Google Calendar, Apple Calendar, Thunderbird, or paste a live `.ics` feed URL.
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void pickStudioFile(
                        { title: 'Import Calendar (.ics)', extensions: ['ics'] },
                        icsFileInputRef.current,
                        (file) => handleImportIcsFile(file)
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Upload className="h-3 w-3" />
                    Import .ics
                  </button>
                  <button
                    type="button"
                    onClick={handleExportIcs}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
                  >
                    <Download className="h-3 w-3" />
                    Export .ics
                  </button>
                  <input
                    ref={icsFileInputRef}
                    type="file"
                    accept=".ics,text/calendar"
                    className="hidden"
                    onChange={(e) => {
                      handleImportIcsFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  value={icsUrlInput}
                  onChange={(e) => setIcsUrlInput(e.target.value)}
                  placeholder="Optional Google / Apple / Nextcloud .ics feed URL..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void handleSyncFeed()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  Sync Feed
                </button>
              </div>
              {syncMeta.lastSyncedAt && (
                <div className="mt-1 text-[10px] text-slate-500">
                  Last synced: {new Date(syncMeta.lastSyncedAt).toLocaleString()}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Selected Day Agenda + Add Event */}
          <div className="flex flex-col p-4 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">Agenda · {selectedDate}</h3>
                <p className="text-[11px] text-slate-400">{dayEvents.length} event(s) scheduled</p>
              </div>
            </div>

            {/* Event List */}
            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {dayEvents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-5 text-center text-xs text-slate-500">
                  No events on {selectedDate}. Add a writing sprint, chapter deadline, or meeting below.
                </div>
              ) : (
                dayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3"
                  >
                    <button
                      type="button"
                      onClick={() => updateCalendarEvent(ev.id, { completed: !ev.completed })}
                      className="mt-0.5 text-slate-400 hover:text-emerald-300"
                      title="Toggle completed"
                    >
                      {ev.completed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs font-semibold text-slate-100 ${ev.completed ? 'line-through opacity-55' : ''}`}>
                        {ev.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className={`rounded border px-1.5 py-0.5 font-medium ${CATEGORY_STYLE[ev.category].chip}`}>
                          {CATEGORY_STYLE[ev.category].label}
                        </span>
                        {ev.startTime && (
                          <span className="font-mono text-slate-400">
                            {ev.startTime}
                            {ev.endTime ? ` - ${ev.endTime}` : ''}
                          </span>
                        )}
                      </div>
                      {ev.notes && <p className="mt-1.5 text-[11px] text-slate-400">{ev.notes}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCalendarEvent(ev.id)}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                      title="Delete event"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Add Event Form */}
            <div className="mt-4 space-y-2 rounded-xl border border-slate-800 bg-slate-950/90 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Add Event on {selectedDate}
              </div>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddEvent();
                }}
                placeholder="e.g. Draft Chapter 2 (1,500 words)"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="time"
                  value={newStart}
                  onChange={(e) => setNewStart(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                />
                <input
                  type="time"
                  value={newEnd}
                  onChange={(e) => setNewEnd(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as CalendarEvent['category'])}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                >
                  <option value="writing">Writing</option>
                  <option value="deadline">Deadline</option>
                  <option value="meeting">Meeting</option>
                  <option value="personal">Personal</option>
                </select>
              </div>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Optional note or word goal..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={handleAddEvent}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Add to Calendar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
