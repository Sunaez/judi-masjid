'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Save, Snowflake, Sun } from 'lucide-react';
import { DEFAULT_JUMUAH_TIMES, getJumuahTime, validateJumuahTimes, type JumuahTimes } from '@/lib/jumuah';
import { recoveringSubscription } from '@/lib/recoveringSubscription';
import { saveJumuahTimes, subscribeJumuahTimes } from '@/lib/firebase/jumuahSettings';

interface JumuahSettingsProps {
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const inputClass =
  'w-full rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] px-4 py-2.5 text-[var(--text-color)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)] disabled:opacity-50';

export default function JumuahSettings({ onSuccess, onError }: JumuahSettingsProps) {
  const [winter, setWinter] = useState(DEFAULT_JUMUAH_TIMES.winter);
  const [summer, setSummer] = useState(DEFAULT_JUMUAH_TIMES.summer);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Until they load, the form stays hidden: defaults shown as if saved could overwrite the real ones.
    return recoveringSubscription<JumuahTimes>(subscribeJumuahTimes,
      (times) => {
        setWinter(times.winter);
        setSummer(times.summer);
        setLoading(false);
      },
      (error) => {
        console.error('[JumuahSettings] Failed to load settings:', error);
        onError("Failed to load Jumu'ah times. Trying again by itself.");
      }
    );
  }, [onError]);

  const validationError = useMemo(() => validateJumuahTimes({ winter, summer }), [winter, summer]);
  const nextFridayTime = validationError ? null : getJumuahTime(new Date(), { winter, summer });

  const handleSave = async () => {
    if (validationError) {
      onError(validationError);
      return;
    }
    setSaving(true);
    try {
      await saveJumuahTimes({ winter, summer });
      onSuccess("Jumu'ah times saved");
    } catch (error) {
      console.error('[JumuahSettings] Failed to save settings:', error);
      onError(error instanceof Error ? error.message : "Failed to save Jumu'ah times");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="aero-panel admin-settings-card">
      <div className="admin-settings-heading">
        <div className="admin-settings-title">
          <span className="rounded-lg bg-[var(--accent-color)] p-3 text-[var(--background-end)]">
            <Clock size={22} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-2xl font-semibold text-[var(--accent-color)]">Jumu&apos;ah Times</h2>
            <p className="text-sm text-[var(--text-muted)]">
              The website and display switch automatically when the clocks change.
            </p>
          </div>
        </div>
        {!loading && nextFridayTime && (
          <div className="admin-settings-status">
            <p>This coming Friday</p>
            <p className="font-semibold text-[var(--accent-color)]">{nextFridayTime}</p>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8" role="status"><span className="sr-only">Loading settings...</span>
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-[var(--secondary-color)] border-t-[var(--accent-color)]" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-1 flex items-center gap-2 text-sm font-medium text-[var(--text-color)]">
                <Snowflake size={16} aria-hidden="true" />
                Winter (GMT)
              </span>
              <input type="time" value={winter} onChange={(e) => setWinter(e.target.value)} disabled={saving} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 flex items-center gap-2 text-sm font-medium text-[var(--text-color)]">
                <Sun size={16} aria-hidden="true" />
                Summer (BST)
              </span>
              <input type="time" value={summer} onChange={(e) => setSummer(e.target.value)} disabled={saving} required className={inputClass} />
            </label>
          </div>
          {validationError && (
            <p className="mt-3 text-sm font-medium text-[var(--status-error)]" role="alert">{validationError}</p>
          )}
        </>
      )}

      <button type="button" onClick={handleSave} disabled={loading || saving || Boolean(validationError)} className="aero-button mt-6">
        <Save size={18} aria-hidden="true" />
        {saving ? 'Saving...' : "Save Jumu'ah Times"}
      </button>
    </section>
  );
}
