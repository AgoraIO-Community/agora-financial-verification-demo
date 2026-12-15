'use client';

import type { VoiceState } from './status';

type TranscriptMessage = {
  turn_id?: string | number;
  uid: number;
  text?: string;
  createdAt?: number;
};
type Props = {
  messageList: TranscriptMessage[];
  currentInProgressMessage: TranscriptMessage | null;
  agentUID: string;
  state?: VoiceState;
  hidden?: boolean;
};

export function QuickstartTranscriptPanel({
  messageList,
  currentInProgressMessage,
  agentUID,
  state = 'ready',
  hidden,
}: Props) {
  const messages = currentInProgressMessage
    ? [...messageList, currentInProgressMessage]
    : messageList;
  const current = messages.at(-1);
  const isAgent = current ? String(current.uid) === agentUID : false;
  return (
    <section id="scenario-transcript" className="bank-caption" hidden={hidden} aria-label="Current conversation turn" aria-live="polite" aria-atomic="true">
      <span className="bank-eyebrow">{current ? (isAgent ? 'Assistant' : 'You') : 'Voice assistant'}</span>
      <p>{current?.text?.trim() || (state === 'connecting' ? 'Connecting your call…' : 'Your conversation will appear here, one complete turn at a time.')}</p>
    </section>
  );
}
