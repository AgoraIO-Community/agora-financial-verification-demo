'use client';

import Image from 'next/image';
import type { MouseEventHandler } from 'react';
import {
  Check, CreditCard, Loader2, LockKeyhole, Mic,
  PhoneIncoming, Plane, ReceiptText, ShieldCheck, ShieldQuestion, Store,
} from 'lucide-react';
import { type BankScenario } from '@/lib/bank-types';
import { bankWelcome, presentation } from '@/lib/presentation';
import { Button } from './ui/button';
import { PreCallBuildButton } from './QuickstartPreCallCard';
import { UseCaseRequestLink } from './DemoFeedback';

const exampleIcons = { ReceiptText, LockKeyhole, Plane, Store, Check, ShieldQuestion };

export function BankWelcome({ scenario, onScenario, onStart, onBuild, onRequestUseCase, loading, error }: {
  scenario: BankScenario;
  onScenario: (scenario: BankScenario) => void;
  onStart: () => void;
  onBuild: MouseEventHandler<HTMLButtonElement>;
  onRequestUseCase: () => void;
  loading: boolean;
  error: string | null;
}) {
  const selected = bankWelcome[scenario];
  return (
    <section className="bank-welcome">
      <div className="bank-hero">
        <div className="bank-intro">
          <h2>{presentation.name}</h2>
          <p aria-live="polite">{selected.description}</p>
        </div>
        <Image className="bank-art" src="/maple-harbor.webp" alt="" width={1380} height={925} priority />
        <div className="bank-start">
          <div className="bank-scenarios" role="group" aria-label="Choose a demo scenario">
            {(['support', 'fraud-alert'] as const).map(mode => {
              const Icon = mode === 'support' ? CreditCard : PhoneIncoming;
              return (
                <button type="button" key={mode} aria-pressed={scenario === mode}
                  onClick={() => onScenario(mode)} disabled={loading}>
                  <Icon size={19} aria-hidden="true" />
                  {bankWelcome[mode].name}
                </button>
              );
            })}
          </div>
          <div className="bank-button-row">
            <Button size="lg" onClick={onStart} disabled={loading} aria-busy={loading}>
              {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Mic aria-hidden="true" />}
              {loading ? 'Connecting…' : selected.start}
            </Button>
            <PreCallBuildButton onBuild={onBuild} />
          </div>
          <p className="bank-note">10-minute voice demo. Microphone required.</p>
          {error && <p role="alert" className="bank-error">Couldn’t connect. Try again or open Inspector for details.</p>}
        </div>
      </div>
      <section className="bank-examples" aria-labelledby="example-title">
        <h3 id="example-title">{selected.prompt}</h3>
        <ul>
          {selected.examples.map(({ icon, title, phrase }) => {
            const Icon = exampleIcons[icon];
            return (
              <li key={title}>
                <strong><Icon size={18} aria-hidden="true" />{title}</strong>
                <p>“{phrase}”</p>
              </li>
            );
          })}
        </ul>
      </section>
      <footer className="bank-footer">
        <p><ShieldCheck size={16} aria-hidden="true" />Use only the sample details shown during the call. All banking activity is simulated.</p>
        <UseCaseRequestLink onOpen={onRequestUseCase} />
      </footer>
    </section>
  );
}
