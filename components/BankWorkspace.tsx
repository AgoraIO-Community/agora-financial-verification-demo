'use client';

import { useState } from 'react';
import { CheckCircle2, CreditCard, LockKeyhole, ShieldCheck } from 'lucide-react';
import { type BankSnapshot, type BankTransaction } from '@/lib/bank-types';

type Action = (tool: string, args?: Record<string, unknown>) => Promise<void>;
const amount = (transaction: BankTransaction) => new Intl.NumberFormat('en-US', { style: 'currency', currency: transaction.currency }).format(transaction.amount);

export function BankWorkspace(props: {
  snapshot: BankSnapshot; onAction: Action; busy: boolean; error: string | null; ended?: boolean;
}) {
  return <BankSessionWorkspace key={props.snapshot.sessionId} {...props} />;
}

function BankSessionWorkspace({ snapshot, onAction, busy, error, ended = false }: {
  snapshot: BankSnapshot; onAction: Action; busy: boolean; error: string | null; ended?: boolean;
}) {
  const [panel, setPanel] = useState<'travel' | 'handoff' | null>(null);
  const [showActivity, setShowActivity] = useState(false);
  const [allTransactions, setAllTransactions] = useState(false);
  const [name, setName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [cardLastFour, setCardLastFour] = useState('');
  const [destination, setDestination] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [reason, setReason] = useState('');
  const verified = snapshot.verification.status === 'verified';
  const lockedOut = snapshot.verification.status === 'locked-out';
  const transaction = snapshot.transactions.find(item => item.id === snapshot.selectedTransactionId);
  const disabled = busy || ended;
  const act = (tool: string, args?: Record<string, unknown>) => { void onAction(tool, args); };
  return <div className="bank-board" aria-busy={busy}>
    {error && <p className="bank-error" role="alert">{error}</p>}
    {!verified ? <section className="bank-panel">
      <div className="bank-panel-header"><h2>First, a demo identity check</h2><ShieldCheck size={20} /></div>
      <p className="bank-note">Speak these fictional details, or enter them below. This checks a sample profile, not your identity.</p>
      <dl className="bank-profile"><div><dt>Name</dt><dd>{snapshot.demoCustomer.name}</dd></div><div><dt>Date of birth</dt><dd>{snapshot.demoCustomer.dateOfBirth}</dd></div><div><dt>Last four</dt><dd>{snapshot.demoCustomer.cardLastFour}</dd></div></dl>
      {lockedOut ? <p className="bank-error" role="status">Three checks did not match. End this session and start a new demo to try again.</p> : <form className="bank-form" onSubmit={event => { event.preventDefault(); act('verify_demo_customer', { name, dateOfBirth, cardLastFour }); }}>
        <label>Fictional name<input value={name} onChange={e => setName(e.target.value)} placeholder={snapshot.demoCustomer.name} autoComplete="off" maxLength={80} required disabled={disabled} /></label>
        <div className="bank-form-row"><label>Sample birth date<input type="date" value={dateOfBirth} onChange={e => setDateOfBirth(e.target.value)} required disabled={disabled} /></label><label>Demo card last four<input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={cardLastFour} onChange={e => setCardLastFour(e.target.value)} placeholder={snapshot.demoCustomer.cardLastFour} autoComplete="off" required disabled={disabled} /></label></div>
        <div className="bank-button-row"><button type="submit" className="bank-primary" disabled={disabled}>Verify sample profile</button><span className="bank-note">{snapshot.verification.attemptsRemaining} attempts left</span></div>
        <p className="bank-note">To explore a failed check, use the sample name and date with card ending 0000.</p>
      </form>}
    </section> : <>
      <section className={`bank-card ${snapshot.card?.status === 'locked' ? 'bank-card-locked' : ''}`} aria-label="Demo card">
        <div className="bank-card-top"><span>MAPLE HARBOR</span><CreditCard size={24} /></div>
        <div className="bank-card-number">•••• •••• •••• {snapshot.card?.lastFour}</div>
        <div className="bank-card-bottom"><span>{snapshot.card?.holder}</span><span className="bank-badge" data-tone={snapshot.card?.status === 'locked' ? 'warning' : 'success'}>{snapshot.card?.status === 'locked' ? 'Locked' : 'Active'} · Demo</span></div>
      </section>
      {snapshot.pendingReview && <section className="bank-panel bank-confirmation" aria-label="Confirm proposed action">
        <div className="bank-panel-header"><h2>Review before we proceed</h2><span className="bank-badge">Your confirmation</span></div>
        <p>{snapshot.pendingReview.summary}</p><p className="bank-note">This changes only your fictional demo records.</p>
        <div className="bank-button-row"><button className="bank-primary" disabled={disabled} onClick={() => act('confirm_bank_action', { reviewId: snapshot.pendingReview!.id, decision: 'confirm' })}>Confirm action</button><button className="bank-secondary" disabled={disabled} onClick={() => act('confirm_bank_action', { reviewId: snapshot.pendingReview!.id, decision: 'decline' })}>Not now</button></div>
      </section>}
      {(!snapshot.pendingReview && (!snapshot.case || showActivity)) && <section className="bank-panel">
        <div className="bank-panel-header"><h2>Recent activity</h2><span className="bank-badge">Verified sample</span></div>
        {!snapshot.transactions.length ? <><p className="bank-note">Ask the assistant about a purchase, or load your demo transactions.</p><button className="bank-secondary" disabled={disabled} onClick={() => act(snapshot.scenario === 'fraud-alert' ? 'get_flagged_transaction' : 'get_recent_transactions')}>View transactions</button></> : !transaction ? <><div className="bank-transactions">{(allTransactions ? snapshot.transactions : snapshot.transactions.slice(0, 3)).map(item => <button className="bank-transaction" type="button" key={item.id} disabled={disabled} onClick={() => act('select_transaction', { transactionId: item.id })}><span><strong>{item.merchant}</strong><small>{item.location} · {item.date}{item.flagged ? ' · Flagged' : ''}</small></span><span className="bank-amount">{amount(item)}</span></button>)}</div>{snapshot.transactions.length > 3 && <button className="bank-link" type="button" onClick={() => setAllTransactions(value => !value)}>{allTransactions ? 'Show recent only' : `View all ${snapshot.transactions.length} transactions`}</button>}</> : <button className="bank-link" disabled={disabled} onClick={() => act('get_recent_transactions')}>← All transactions</button>}
        {transaction && <div className="bank-detail"><h3>{transaction.merchant}</h3><p>{amount(transaction)} · {transaction.location}<br /><span className="bank-note">{transaction.category} · {transaction.date}<br />Statement name: {transaction.descriptor}</span></p><p>{transaction.response === 'unreviewed' ? 'Do you recognize this purchase?' : transaction.response === 'recognized' ? 'You recognized this purchase.' : 'You reported this purchase as unfamiliar.'}</p>
          <div className="bank-action-grid"><button className="bank-secondary" disabled={disabled} onClick={() => act('record_transaction_response', { transactionId: transaction.id, recognized: true })}>Yes, that was me</button><button className="bank-secondary" disabled={disabled} onClick={() => act('record_transaction_response', { transactionId: transaction.id, recognized: false })}>I don’t recognize it</button></div>
          {transaction.response === 'unrecognized' && !snapshot.case && <div className="bank-button-row"><button className="bank-primary" disabled={disabled} onClick={() => act('lock_card_and_open_case', { transactionId: transaction.id })}>Review card lock & case</button></div>}
        </div>}
      </section>}
      {snapshot.case && <section className="bank-panel bank-receipt"><CheckCircle2 size={22} /><div><h3>Card locked. Case opened.</h3><p>{snapshot.case.reference} · Simulated loss-prevention case<br />No real bank or staff has been contacted.</p><button className="bank-link" onClick={() => setShowActivity(value => !value)}>{showActivity ? 'Hide purchase details' : 'View purchase details'}</button></div></section>}
      {!snapshot.case && snapshot.card?.status === 'locked' && <section className="bank-panel bank-receipt"><LockKeyhole size={22} /><div><h3>Your demo card is locked</h3><p>This is a simulated card action.</p></div></section>}
      {snapshot.travelNotice && <section className="bank-panel bank-receipt"><CheckCircle2 size={22} /><div><h3>Travel notice saved</h3><p>{snapshot.travelNotice.destination} · Returning {snapshot.travelNotice.returnDate}<br />Saved for this demo session only.</p></div></section>}
      {snapshot.handoff && <section className="bank-panel bank-receipt"><CheckCircle2 size={22} /><div><h3>Specialist request recorded</h3><p>{snapshot.handoff.reference} · {snapshot.handoff.queue}<br />{snapshot.handoff.reason}<br />Simulated queue; no real callback will occur.</p></div></section>}
      {!ended && !snapshot.pendingReview && <section className="bank-panel"><h2>Card services</h2><div className="bank-action-grid"><button className="bank-secondary" disabled={disabled || snapshot.card?.status === 'locked'} onClick={() => act('lock_card')}>Lock lost card</button><button className="bank-secondary" disabled={disabled || snapshot.card?.status === 'locked'} onClick={() => setPanel(panel === 'travel' ? null : 'travel')}>Travel notice</button><button className="bank-secondary" disabled={disabled} onClick={() => setPanel(panel === 'handoff' ? null : 'handoff')}>Specialist help</button></div>
        {panel === 'travel' && <form className="bank-form bank-detail" onSubmit={event => { event.preventDefault(); act('set_travel_notice', { destination, returnDate }); }}><label>Destination<input value={destination} onChange={e => setDestination(e.target.value)} placeholder="Lisbon, Portugal" maxLength={80} required /></label><label>Return date<input type="date" value={returnDate} onChange={e => setReturnDate(e.target.value)} required /></label><button className="bank-secondary" disabled={disabled || snapshot.card?.status === 'locked'}>Review travel notice</button></form>}
        {panel === 'handoff' && <form className="bank-form bank-detail" onSubmit={event => { event.preventDefault(); act('request_specialist_handoff', { reason, summary: reason }); }}><label>What would you like help with?<textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="I have a question about replacing my card." maxLength={240} required /></label><button className="bank-secondary" disabled={disabled}>Review specialist request</button></form>}
      </section>}
    </>}
  </div>;
}
