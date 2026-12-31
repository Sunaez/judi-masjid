'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Pencil, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import AdminDialog from '../../AdminComponents/AdminDialog';
import { useNow } from '../useTodaysTimes';
import {
  archiveTimetable,
  deleteTimetable,
  formatFileSize,
  getTimetables,
  restoreTimetable,
  timetableSrc,
  updateTimetable,
  uploadTimetable,
  validateFile,
  type TimetableFile,
} from '@/lib/firebase/timetableStorage';
import {
  addDays,
  covers,
  guessPeriod,
  isIsoDate,
  isReplacedBy,
  monthOf,
  mosqueToday,
  nextRamadan,
  periodName,
  periodOf,
  pickTimetables,
  RAMADAN_OFFER_DAYS,
  samePeriod,
  type TimetablePeriod,
} from '@/lib/timetableSchedule';

interface ManageTimetablesProps {
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

interface Draft {
  /** The timetable being changed, or null for a new upload. */
  editing: TimetableFile | null;
  file: File | null;
  previewUrl: string;
  period: TimetablePeriod;
  label: string;
  /** The name was typed by hand, so changing the dates must not replace it. */
  labelTouched: boolean;
}

const defaultLabel = (period: TimetablePeriod) => `${periodName(period)} timetable`;
const longDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const isValidPeriod = ({ startDate, endDate }: TimetablePeriod) => isIsoDate(startDate) && isIsoDate(endDate) && startDate <= endDate;

/** What the chosen days mean, in a sentence. */
function describe(period: TimetablePeriod, today: string): string {
  if (!isValidPeriod(period)) return 'Choose a first day and a last day that is not before it.';
  if (period.endDate < today) return 'These days are over, so visitors will not see it.';
  const until = `It comes off by itself after ${longDate(period.endDate)}.`;
  return period.startDate <= today ? `Shows on the website straight away. ${until}` : `Shows by itself from midnight on ${longDate(period.startDate)}. ${until}`;
}

export default function ManageTimetables({ onSuccess, onError }: ManageTimetablesProps) {
  // Moves on at midnight, so a page left open doesn't guess the month from yesterday.
  const today = mosqueToday(useNow());
  const [timetables, setTimetables] = useState<TimetableFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [chosenDay, setCheckDay] = useState<string | null>(null);
  const checkDay = chosenDay ?? today;
  const [confirmDelete, setConfirmDelete] = useState<TimetableFile | null>(null);
  const [preview, setPreview] = useState<TimetableFile | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // Set by a "+ Add" button: the file chosen next is for these days, whatever it is called.
  const chosenPeriod = useRef<TimetablePeriod | null>(null);
  const saving = progress !== null;

  useEffect(() => {
    if (!saving) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saving]);
  const previewUrl = draft?.previewUrl;
  useEffect(() => () => { if (previewUrl?.startsWith('blob:')) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const load = useCallback(async () => {
    try {
      setTimetables(await getTimetables());
    } catch (error) {
      console.error('Failed to fetch timetables:', error);
      onError('Failed to load timetables');
    } finally {
      setLoading(false);
    }
  }, [onError]);
  useEffect(() => { void load(); }, [load]);

  // ---------- The schedule ----------
  const { scheduled, undated, past, archived } = useMemo(() => {
    const current = timetables.filter(timetable => !timetable.archived);
    // Newest upload first, as the website reads them.
    const dated = current.flatMap(timetable => { const period = periodOf(timetable); return period ? [{ ...period, timetable }] : []; });
    return {
      scheduled: dated.filter(({ endDate }) => endDate >= today),
      past: dated.filter(({ endDate }) => endDate < today).map(({ timetable }) => timetable),
      undated: current.filter(timetable => !periodOf(timetable)),
      archived: timetables.filter(timetable => timetable.archived),
    };
  }, [timetables, today]);

  const ramadan = useMemo(() => nextRamadan(today), [today]);
  const offerRamadan = addDays(ramadan.startDate, -RAMADAN_OFFER_DAYS) <= today;
  const isRamadanAdded = scheduled.some(({ kind }) => kind === 'ramadan');

  const slots = useMemo(() => {
    const expected = [monthOf(today), monthOf(today, 1), monthOf(today, 2), ...(offerRamadan && !isRamadanAdded ? [ramadan] : [])]
      .filter(period => !scheduled.some(existing => samePeriod(existing, period)))
      .map(period => ({ ...period, timetable: null }));
    return [...scheduled, ...expected].sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [today, offerRamadan, isRamadanAdded, ramadan, scheduled]);

  const choices = useMemo(() => {
    const periods = [monthOf(today), monthOf(today, 1), ...(offerRamadan ? [ramadan] : [])];
    if (draft && isValidPeriod(draft.period) && !periods.some(period => samePeriod(period, draft.period))) periods.push(draft.period);
    return periods;
  }, [today, offerRamadan, ramadan, draft]);

  const live = pickTimetables(scheduled, today);
  const checked = isIsoDate(checkDay) ? pickTimetables(scheduled, checkDay) : null;
  const replaces = draft && !draft.editing ? scheduled.find(existing => isReplacedBy(existing, draft.period))?.timetable : undefined;

  // ---------- Choosing a file ----------
  const chooseFile = (period: TimetablePeriod | null) => {
    chosenPeriod.current = period;
    fileInput.current?.click();
  };

  const startUpload = (file: File) => {
    const problem = validateFile(file);
    if (problem) {
      onError(problem);
      return;
    }
    const period = chosenPeriod.current ?? guessPeriod(file.name, today, scheduled);
    chosenPeriod.current = null;
    setDraft({ editing: null, file, previewUrl: URL.createObjectURL(file), period, label: defaultLabel(period), labelTouched: false });
  };

  const startEdit = (timetable: TimetableFile) => {
    const period = periodOf(timetable) ?? monthOf(today);
    setDraft({ editing: timetable, file: null, previewUrl: timetableSrc(timetable), period, label: timetable.label, labelTouched: true });
  };

  const setPeriod = (period: TimetablePeriod) =>
    setDraft(current => current && { ...current, period, label: current.labelTouched || !isValidPeriod(period) ? current.label : defaultLabel(period) });

  /** Moving a date by hand keeps Ramadan as Ramadan (moon sighting); a month becomes custom days. */
  const setDate = (field: 'startDate' | 'endDate', value: string) => {
    if (!draft) return;
    const next = { ...draft.period, [field]: value };
    if (next.kind !== 'ramadan') {
      next.kind = 'custom';
      if (isValidPeriod(next) && samePeriod(next, monthOf(next.startDate))) next.kind = 'month';
    }
    setPeriod(next);
  };

  // ---------- Saving ----------
  const save = async () => {
    if (!draft || saving || !isValidPeriod(draft.period)) return;
    const label = draft.label.trim() || defaultLabel(draft.period);
    setProgress(0);
    try {
      if (draft.editing) await updateTimetable(draft.editing.id, label, draft.period);
      else await uploadTimetable(draft.file!, label, draft.period, timetables, setProgress);
      onSuccess(`"${label}" saved. ${describe(draft.period, today)}`);
      setDraft(null);
      await load();
    } catch (error) {
      console.error('Timetable save error:', error);
      onError(error instanceof Error ? error.message : 'Failed to save the timetable');
    } finally {
      setProgress(null);
    }
  };

  const run = async (timetable: TimetableFile, action: () => Promise<void>, done: string, failed: string) => {
    setBusyId(timetable.id);
    try {
      await action();
      onSuccess(done);
      await load();
    } catch (error) {
      console.error(error);
      onError(failed);
    } finally {
      setBusyId(null);
      setConfirmDelete(null);
    }
  };

  // ---------- Rows ----------
  const row = (timetable: TimetableFile, status: string, tone?: 'live' | 'attention') => {
    const period = periodOf(timetable);
    const busy = busyId === timetable.id;
    return (
      <li key={timetable.id} className="admin-timetable-row">
        <button type="button" className="admin-timetable-thumb" onClick={() => setPreview(timetable)} aria-label={`Preview ${timetable.label}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={timetableSrc(timetable)} alt="" />
        </button>
        <div className="admin-timetable-info">
          <strong>{timetable.label}</strong>
          <span>{period ? `${longDate(period.startDate)} to ${longDate(period.endDate)}` : `Uploaded as ${timetable.originalName}`} &middot; {formatFileSize(timetable.size)}</span>
        </div>
        <span className="admin-timetable-status" data-tone={tone}>{status}</span>
        <div className="admin-timetable-actions">
          {timetable.archived ? (
            <button type="button" disabled={busy} onClick={() => run(timetable, () => restoreTimetable(timetable.id), `"${timetable.label}" restored`, 'Failed to restore timetable')}><RotateCcw size={16} aria-hidden="true" /> Restore</button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => startEdit(timetable)}><Pencil size={16} aria-hidden="true" /> {period ? 'Edit' : 'Set dates'}</button>
              <button type="button" disabled={busy} onClick={() => run(timetable, () => archiveTimetable(timetable.id), `"${timetable.label}" archived`, 'Failed to archive timetable')}><Archive size={16} aria-hidden="true" /> Archive</button>
            </>
          )}
          <button type="button" disabled={busy} onClick={() => setConfirmDelete(timetable)} aria-label={`Delete ${timetable.label}`}><Trash2 size={16} aria-hidden="true" /></button>
        </div>
      </li>
    );
  };

  const statusOf = (timetable: TimetableFile, period: TimetablePeriod): [string, 'live'?] => {
    if (live.main?.timetable.id === timetable.id) return ['Live now', 'live'];
    if (live.also?.timetable.id === timetable.id) return ['Live as second link', 'live'];
    return [covers(period, today) ? 'Hidden by another for these days' : `Starts ${longDate(period.startDate)}`];
  };

  if (loading) return <div className="admin-loading" role="status">Loading timetables...</div>;

  return (
    <div className="space-y-6">
      <input ref={fileInput} type="file" accept=".png,.jpg,.jpeg" className="hidden" aria-label="Timetable image"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) startUpload(file);
        }} />

      {draft ? (
        <form className="admin-timetable-form" onSubmit={event => { event.preventDefault(); void save(); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={draft.previewUrl} alt="The timetable you chose" />
          <div className="space-y-4">
            <fieldset disabled={saving}>
              <legend>This timetable is for</legend>
              <div className="flex flex-wrap gap-2">
                {choices.map(period => (
                  <button key={`${period.startDate}-${period.endDate}`} type="button" className="admin-choice"
                    aria-pressed={samePeriod(period, draft.period)} onClick={() => setPeriod(period)}>{periodName(period)}</button>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <label>First day<input type="date" required value={draft.period.startDate} disabled={saving} onChange={event => setDate('startDate', event.target.value)} /></label>
              <label>Last day<input type="date" required value={draft.period.endDate} disabled={saving} onChange={event => setDate('endDate', event.target.value)} /></label>
            </div>
            <label className="block">Name shown to visitors
              <input type="text" value={draft.label} disabled={saving} onChange={event => setDraft({ ...draft, label: event.target.value, labelTouched: true })} />
            </label>
            <p role="status" className="admin-editor-note">
              {describe(draft.period, today)}
              {draft.period.kind === 'ramadan' && ' Dates are calculated; change them if the moon sighting differs.'}
              {replaces && ` It replaces "${replaces.label}", which moves to the archive.`}
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="aero-button" disabled={saving || !isValidPeriod(draft.period)}>
                <Upload size={17} aria-hidden="true" /> {saving ? `Saving${progress ? ` ${progress}%` : '...'}` : draft.editing ? 'Save changes' : 'Upload'}
              </button>
              <button type="button" className="aero-button aero-button-secondary" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
            </div>
          </div>
        </form>
      ) : (
        <button type="button" className="admin-timetable-drop" data-over={dragOver || undefined} onClick={() => chooseFile(null)}
          onDragOver={event => { event.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={event => {
            event.preventDefault();
            setDragOver(false);
            chosenPeriod.current = null;
            const file = event.dataTransfer.files[0];
            if (file) startUpload(file);
          }}>
          <Upload size={24} aria-hidden="true" />
          <span><strong>Add a timetable</strong><small>Drop an image here or click to choose. The month is filled in for you. PNG or JPG, up to 5 MB.</small></span>
        </button>
      )}

      <section aria-labelledby="timetable-schedule">
        <div className="admin-section-heading"><h2 id="timetable-schedule">Schedule</h2><span>The website changes over by itself at midnight</span></div>
        <ul className="admin-timetable-list">
          {undated.map(timetable => row(timetable, 'Not shown: needs dates', 'attention'))}
          {slots.map(slot => slot.timetable ? row(slot.timetable, ...statusOf(slot.timetable, slot)) : (
            <li key={`${slot.kind}-${slot.startDate}`} className="admin-timetable-row admin-timetable-empty">
              <div className="admin-timetable-info"><strong>{periodName(slot)}</strong><span>{longDate(slot.startDate)} to {longDate(slot.endDate)}</span></div>
              <div className="admin-timetable-actions">
                <button type="button" disabled={saving} onClick={() => chooseFile({ kind: slot.kind, startDate: slot.startDate, endDate: slot.endDate })} aria-label={`Add ${periodName(slot)}`}><Plus size={16} aria-hidden="true" /> Add</button>
              </div>
            </li>
          ))}
        </ul>
        <div className="admin-timetable-check">
          <label>What will visitors see on <input type="date" value={checkDay} onChange={event => setCheckDay(event.target.value)} /></label>
          <p>
            {!checked ? 'Choose a date.' : checked.main
              ? <><strong>{checked.main.timetable.label}</strong>{checked.also && <>, with a second link to {checked.also.timetable.label}</>}</>
              : 'No uploaded timetable for that day.'}
          </p>
        </div>
      </section>

      {past.length + archived.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 font-semibold">Past and archived ({past.length + archived.length})</summary>
          <ul className="admin-timetable-list">{past.map(timetable => row(timetable, 'Ended'))}{archived.map(timetable => row(timetable, 'Archived'))}</ul>
        </details>
      )}

      {preview && (
        <AdminDialog open onClose={() => setPreview(null)} title={preview.label} wide>
          <a href={timetableSrc(preview)} download={preview.originalName} className="aero-button aero-button-secondary mb-4">Download timetable</a>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={timetableSrc(preview)} alt={preview.label} className="h-auto w-full rounded-xl" />
        </AdminDialog>
      )}
      {confirmDelete && (
        <AdminDialog open onClose={() => setConfirmDelete(null)} title="Delete timetable?" busy={busyId !== null}
          description={`"${confirmDelete.label}" will be permanently removed. This cannot be undone. Archive it instead if you may need it again.`}>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" data-autofocus className="aero-button aero-button-secondary" disabled={busyId !== null} onClick={() => setConfirmDelete(null)}>Cancel</button>
            <button type="button" className="admin-danger-button" disabled={busyId !== null}
              onClick={() => run(confirmDelete, () => deleteTimetable(confirmDelete), 'Timetable deleted', 'Failed to delete timetable')}>Delete timetable</button>
          </div>
        </AdminDialog>
      )}
    </div>
  );
}
