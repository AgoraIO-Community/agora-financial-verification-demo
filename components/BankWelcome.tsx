'use client';

import { PreCallBuildButton } from './QuickstartPreCallCard';
import { ArrowUpRight, CreditCard, PhoneIncoming, ShieldCheck } from 'lucide-react';
import type { MouseEventHandler } from 'react';

export type BankScenario = 'support' | 'fraud-alert';
export function BankWelcome({ scenario, onScenario, onStart, onBuild, loading, error }: {
  scenario: BankScenario;
  onScenario: (scenario: BankScenario) => void;
  onStart: () => void;
  onBuild: MouseEventHandler<HTMLButtonElement>;
  loading: boolean;
  error: string | null;
}) {
  return <section className="bank-welcome">
    <div className="bank-welcome-copy">
      <span className="bank-eyebrow"><ShieldCheck size={15} /> Maple Harbor Bank · fictional demo</span>
      <h2>A little clarity.<br /><span>A lot more confidence.</span></h2>
      <p>Talk through an unfamiliar charge, protect your card, or tell us about your next trip.</p>
    </div>
    <div className="bank-scenarios" role="group" aria-label="Choose a demo scenario">
      <button type="button" aria-pressed={scenario === 'support'} className="bank-scenario" onClick={() => onScenario('support')} disabled={loading}>
        <CreditCard size={21} /><strong>Card support</strong><span>You call us. Review a charge or manage your card.</span>
      </button>
      <button type="button" aria-pressed={scenario === 'fraud-alert'} className="bank-scenario" onClick={() => onScenario('fraud-alert')} disabled={loading}>
        <PhoneIncoming size={21} /><strong>Fraud alert</strong><span>The agent opens with an alert. Simulated in your browser.</span>
      </button>
    </div>
    <p className="bank-note">Use the fictional profile shown when the session starts. No real card, identity details, or money needed.</p>
    {error && <p role="alert" className="bank-error">{error}</p>}
    <div className="bank-button-row">
      <button className="bank-primary" type="button" disabled={loading} onClick={onStart}>{loading ? 'Connecting…' : scenario === 'support' ? 'Talk to card support' : 'Try the fraud alert'} <ArrowUpRight size={17} /></button>
      <PreCallBuildButton onBuild={onBuild} />
    </div>
  </section>;
}
