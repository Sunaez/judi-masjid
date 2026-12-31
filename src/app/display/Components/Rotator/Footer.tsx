// src/app/display/Components/Rotator/Footer.tsx
'use client';

import React from 'react';
import { messageReference } from '@/lib/messageRules';
import type { MessageData } from './types';

/** Where the words are from: "Al-Hijr 15:49" or "Sahih al-Bukhari 1032 (Sahih)". */
export default function Footer({ message }: { message: MessageData }) {
  const reference = messageReference(message);
  if (!reference) return null;
  const grade = message.sourceType === 'hadith' ? message.hadith?.authenticity?.trim() : '';
  return (
    <div className="flex-none pt-4 text-center" style={{ color: 'var(--accent-color)', fontSize: 32, lineHeight: 1.4 }}>
      {reference}{grade ? ` (${grade})` : ''}
    </div>
  );
}
