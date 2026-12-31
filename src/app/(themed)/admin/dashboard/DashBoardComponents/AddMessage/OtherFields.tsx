'use client';

import React from 'react';

type OtherFieldsProps = {
  englishText: string;
  setEnglishText: (text: string) => void;
  arabicText: string;
  setArabicText: (text: string) => void;
};

/** A custom announcement. The display shows whichever languages are filled in, keeping line breaks. */
export default function OtherFields({ englishText, setEnglishText, arabicText, setArabicText }: OtherFieldsProps) {
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="message-english" className="mb-1 block text-sm font-medium">English text</label>
        <textarea id="message-english" rows={4} value={englishText} onChange={e => setEnglishText(e.target.value)}
          className="w-full" placeholder="e.g. Community iftar this Saturday at 6pm" />
      </div>
      <div>
        <label htmlFor="message-arabic" className="mb-1 block text-sm font-medium">Arabic text (optional)</label>
        <textarea id="message-arabic" rows={3} dir="rtl" value={arabicText} onChange={e => setArabicText(e.target.value)} className="w-full" />
      </div>
    </div>
  );
}
