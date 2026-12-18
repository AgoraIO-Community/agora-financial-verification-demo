'use client';

import { useState } from 'react';
import {
  ArrowLeft, CheckCircle2, ChevronRight, CreditCard, Headphones, LockKeyhole,
  Plane, ReceiptText, ShieldAlert, ShieldCheck,
} from 'lucide-react';
import type { BankSnapshot, BankTransaction } from '@/lib/bank-types';

type WorkspaceProps = {
  snapshot: BankSnapshot;
  onAction: (tool: string, args?: Record<string, unknown>) => Promise<void>;
  busy: boolean;
  error: string | null;
  ended?: boolean;
};

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function BankWorkspace(props: WorkspaceProps) {
  return <BankSessionWorkspace key={props.snapshot.sessionId} {...props} />;
}

function IdentityCheck({ snapshot, onAction, busy, ended }: WorkspaceProps) {
  const { demoCustomer, verification } = snapshot;
  const lockedOut = verification.status === 'locked-out';
  const attempts = verification.attemptsRemaining;
  if (ended) return <p className="bank-note">The sample profile wasn’t verified.</p>;

  return (
    <section className="bank-panel bank-identity">
      <h2><ShieldCheck aria-hidden="true" />Verify the sample profile</h2>
      <p className="bank-note">Read these details to the assistant when asked. Never share real banking information.</p>
      <dl className="bank-profile">
        <div><dt>Name</dt><dd>{demoCustomer.name}</dd></div>
        <div><dt>Date of birth</dt><dd>{demoCustomer.dateOfBirth}</dd></div>
        <div><dt>Last four digits</dt><dd>{demoCustomer.cardLastFour}</dd></div>
      </dl>
      {lockedOut ? (
        <p className="bank-error" role="status">Three checks did not match. End this session and start a new demo to try again.</p>
      ) : (
        <form className="bank-form" autoComplete="off" onSubmit={event => {
          event.preventDefault();
          void onAction('verify_demo_customer', Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <h3>Or enter the details here</h3>
          <label>Fictional name<input name="name" placeholder={demoCustomer.name} maxLength={80} required disabled={busy} /></label>
          <div className="bank-form-row">
            <label>Sample birth date<input name="dateOfBirth" type="date" required disabled={busy} /></label>
            <label>Demo card last four<input name="cardLastFour" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder={demoCustomer.cardLastFour} required disabled={busy} /></label>
          </div>
          <div className="bank-button-row">
            <button type="submit" className="bank-primary" disabled={busy}>Verify sample profile</button>
            <span className="bank-note" role="status">{attempts} {attempts === 1 ? 'attempt' : 'attempts'} left</span>
          </div>
          <p className="bank-note">To try a failed check, use the sample name and date with card ending 0000.</p>
        </form>
      )}
    </section>
  );
}

function DemoCard({ card }: { card: NonNullable<BankSnapshot['card']> }) {
  const locked = card.status === 'locked';
  return (
    <section className="bank-card" data-locked={locked} aria-label="Demo card">
      <div className="bank-card-top">
        <span><CreditCard size={20} aria-hidden="true" />Maple Harbor</span>
        <span className="bank-badge" data-tone={locked ? 'warning' : 'success'}>
          {locked ? <LockKeyhole size={14} /> : <CheckCircle2 size={14} />}{locked ? 'Locked' : 'Active'}
        </span>
      </div>
      <div className="bank-card-number" role="img" aria-label={'Card ending ' + card.lastFour}>•••• •••• •••• {card.lastFour}</div>
      <div className="bank-card-bottom"><span>{card.holder}</span><span>Demo card</span></div>
    </section>
  );
}

function TransactionDetail({ transaction, onAction, busy, ended, snapshot }: WorkspaceProps & { transaction: BankTransaction }) {
  const { id, merchant, location, category, date, descriptor, amount, response } = transaction;
  const respond = (recognized: boolean) => onAction('record_transaction_response', { transactionId: id, recognized });
  return (
    <section className="bank-panel bank-detail">
      <div className="bank-panel-header">
        {ended ? <h2>Purchase details</h2> : (
          <button className="bank-link" disabled={busy} onClick={() => onAction('get_recent_transactions')}>
            <ArrowLeft size={16} /> All transactions
          </button>
        )}
        {transaction.flagged && <span className="bank-badge" data-tone="warning"><ShieldAlert size={14} />Flagged</span>}
      </div>
      <div className="bank-merchant"><h3>{merchant}</h3><strong>{currency.format(amount)}</strong></div>
      <p className="bank-note">{location} · {date}</p>
      <dl className="bank-facts">
        <div><dt>Category</dt><dd>{category}</dd></div>
        <div><dt>Statement name</dt><dd>{descriptor}</dd></div>
      </dl>
      <p role="status">{response === 'unreviewed'
        ? ended ? 'Purchase not reviewed.' : 'Do you recognize this purchase?'
        : response === 'recognized' ? 'You recognized this purchase.' : 'You reported this purchase as unfamiliar.'}</p>
      {!ended && <>
        <div className="bank-action-grid">
          <button className="bank-secondary" aria-pressed={response === 'recognized'} disabled={busy} onClick={() => respond(true)}>Yes, that was me</button>
          <button className="bank-secondary" aria-pressed={response === 'unrecognized'} disabled={busy} onClick={() => respond(false)}>I don’t recognize it</button>
        </div>
        {response === 'unrecognized' && !snapshot.case && (
          <div className="bank-button-row">
            <button className="bank-primary" disabled={busy} onClick={() => onAction('lock_card_and_open_case', { transactionId: id })}>Review card lock &amp; case</button>
          </div>
        )}
      </>}
    </section>
  );
}

function Activity(props: WorkspaceProps) {
  const { snapshot, onAction, busy, ended } = props;
  const [all, setAll] = useState(false);
  const { transactions, selectedTransactionId, scenario } = snapshot;
  const selected = transactions.find(item => item.id === selectedTransactionId);
  if (selected) return <TransactionDetail {...props} transaction={selected} />;
  if (ended && !transactions.length) return null;
  return (
    <section className="bank-panel">
      <div className="bank-panel-header">
        <h2>Recent activity</h2>
        <span className="bank-badge"><ShieldCheck size={14} />Verified sample</span>
      </div>
      {!transactions.length ? <>
        <p className="bank-note">Ask the assistant about a purchase or view the sample transactions here.</p>
        <div className="bank-button-row">
          <button className="bank-secondary" disabled={busy} onClick={() => onAction(scenario === 'fraud-alert' ? 'get_flagged_transaction' : 'get_recent_transactions')}>
            <ReceiptText size={17} />View transactions
          </button>
        </div>
      </> : <>
        <div className="bank-transactions">
          {(all ? transactions : transactions.slice(0, 3)).map(item => (
            <button className="bank-transaction" key={item.id} disabled={busy || ended} onClick={() => onAction('select_transaction', { transactionId: item.id })}>
              <span>
                <strong>{item.merchant}</strong>
                <small>{item.location} · {item.date}{item.flagged && <span> · Flagged</span>}</small>
              </span>
              <span className="bank-amount">{currency.format(item.amount)}{!ended && <ChevronRight size={16} />}</span>
            </button>
          ))}
        </div>
        {transactions.length > 3 && <button className="bank-link" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show recent only' : 'View all ' + transactions.length + ' transactions'}
        </button>}
      </>}
    </section>
  );
}

function CardServices({ snapshot, onAction, busy }: WorkspaceProps) {
  const [panel, setPanel] = useState<'travel' | 'handoff' | null>(null);
  const locked = snapshot.card?.status === 'locked';
  return (
    <section className="bank-panel" hidden={!!snapshot.pendingReview}>
      <h2>Card services</h2>
      <div className="bank-action-grid">
        <button className="bank-secondary" disabled={busy || locked} onClick={() => onAction('lock_card')}>
          <LockKeyhole size={16} />Lock lost card
        </button>
        <button className="bank-secondary" disabled={busy || locked} aria-expanded={panel === 'travel' && !locked}
          onClick={() => setPanel(panel === 'travel' ? null : 'travel')}>
          <Plane size={16} />Travel notice
        </button>
        <button className="bank-secondary" disabled={busy} aria-expanded={panel === 'handoff'}
          onClick={() => setPanel(panel === 'handoff' ? null : 'handoff')}>
          <Headphones size={16} />Specialist help
        </button>
      </div>
      {!locked && (
        <form hidden={panel !== 'travel'} className="bank-form" onSubmit={event => {
          event.preventDefault();
          void onAction('set_travel_notice', Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <div className="bank-form-row">
            <label>Destination<input name="destination" placeholder="Lisbon, Portugal" maxLength={80} required /></label>
            <label>Return date<input name="returnDate" type="date" required /></label>
          </div>
          <button className="bank-primary" disabled={busy}>Review travel notice</button>
        </form>
      )}
      <form hidden={panel !== 'handoff'} className="bank-form" onSubmit={event => {
        event.preventDefault();
        const reason = new FormData(event.currentTarget).get('reason');
        void onAction('request_specialist_handoff', { reason, summary: reason });
      }}>
        <label>What would you like help with?<textarea name="reason" placeholder="I have a question about replacing my card." maxLength={240} required /></label>
        <button className="bank-primary" disabled={busy}>Review specialist request</button>
      </form>
    </section>
  );
}

function BankSessionWorkspace(props: WorkspaceProps) {
  const { snapshot, onAction, busy, ended, error } = props;
  const { verification, card, pendingReview, travelNotice, handoff } = snapshot;
  const [showActivity, setShowActivity] = useState(false);
  return (
    <div className="bank-board" aria-busy={busy}>
      {error && <p className="bank-error" role="alert">{error}</p>}
      {verification.status !== 'verified' ? <IdentityCheck {...props} /> : <>
        {card && <DemoCard card={card} />}
        {pendingReview && (
          <section className="bank-panel bank-confirmation" aria-label="Proposed action">
            <h2><ShieldCheck size={21} />{ended ? 'Unconfirmed request' : 'Review before we proceed'}</h2>
            <p>{pendingReview.summary}</p>
            {!ended && <>
              <p className="bank-note">Confirm by voice or below. Only your demo records will change.</p>
              <div className="bank-button-row">
                <button className="bank-primary" disabled={busy} onClick={() => onAction('confirm_bank_action', { reviewId: pendingReview.id, decision: 'confirm' })}>Confirm action</button>
                <button className="bank-secondary" disabled={busy} onClick={() => onAction('confirm_bank_action', { reviewId: pendingReview.id, decision: 'decline' })}>Not now</button>
              </div>
            </>}
          </section>
        )}
        {snapshot.case ? (
          <section className="bank-panel bank-receipt">
            <CheckCircle2 /><div>
              <h3>Card locked. Case opened.</h3>
              <p>{snapshot.case.reference} · Simulated loss-prevention case<br />No real bank or staff has been contacted.</p>
              {!pendingReview && <button className="bank-link" aria-expanded={showActivity} onClick={() => setShowActivity(!showActivity)}>
                {showActivity ? 'Hide purchase details' : 'View purchase details'}
              </button>}
            </div>
          </section>
        ) : card?.status === 'locked' && (
          <section className="bank-panel bank-receipt">
            <LockKeyhole /><div><h3>Your demo card is locked</h3><p>This is a simulated card action.</p></div>
          </section>
        )}
        {travelNotice && (
          <section className="bank-panel bank-receipt">
            <CheckCircle2 /><div><h3>Travel notice saved</h3>
              <p>{travelNotice.destination} · Returning {travelNotice.returnDate}<br />Saved for this demo session only.</p>
            </div>
          </section>
        )}
        {handoff && (
          <section className="bank-panel bank-receipt">
            <CheckCircle2 /><div><h3>Specialist request recorded</h3>
              <p>{handoff.reference} · {handoff.queue}<br />{handoff.reason}<br />This demo won’t place a callback.</p>
            </div>
          </section>
        )}
        {!pendingReview && (!snapshot.case || showActivity) && <Activity {...props} />}
        {!ended && <CardServices {...props} />}
      </>}
    </div>
  );
}
