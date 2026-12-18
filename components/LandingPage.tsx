'use client';

import { type ReactNode } from 'react';
import { EMPTY_INSPECTION, type InspectionSnapshot } from '@/lib/inspection';
import type { AgentSignalSnapshot } from '@/lib/agent-signal';
import { FeedbackDrawer, PostCallFeedback } from './DemoFeedback';
import { ScenarioIdentity } from './ScenarioIdentity';
import { Dialog } from './ui/dialog';
import { ScenarioFaq } from './ScenarioFaq';
import { ConversationWorkspace } from './ConversationWorkspace';
import { BankWelcome } from './BankWelcome';
import { BankWorkspace } from './BankWorkspace';
import type { BankSnapshot, BankResult, BankScenario } from '@/lib/bank-types';
import { ScenarioInspector } from './ScenarioInspector';
import { DeveloperGuide } from './DeveloperGuide';

import { Button } from './ui/button';

import { useState, useRef, Suspense, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { getScenarioPresentation } from '@/lib/presentation';
import type { RTMClient } from 'agora-rtm';
import type {
  AgoraTokenData,
  ClientStartRequest,
  AgentResponse,
  AgoraRenewalTokens,
} from '../types/conversation';
import { ErrorBoundary } from './ErrorBoundary';
import { LoadingSkeleton } from './LoadingSkeleton';

// Dynamically import the ConversationComponent with ssr disabled
const ConversationComponent = dynamic(() => import('./ConversationComponent'), {
  ssr: false,
});

// Dynamically import AgoraRTCProvider (browser-only).
// The AgoraVoiceAI toolkit is initialized inside ConversationComponent after
// the RTC join succeeds, so this wrapper only needs to provide the RTC client.
const AgoraProvider = dynamic(
  async () => {
    const { AgoraRTCProvider, default: AgoraRTC } =
      await import('agora-rtc-react');
    return {
      default: function AgoraProviders({
        children,
      }: {
        children: React.ReactNode;
      }) {
        // useRef persists across StrictMode's simulated unmount/remount, so only
        // one RTC client is ever created per session (useMemo creates two in StrictMode).
        const clientRef = useRef<ReturnType<
          typeof AgoraRTC.createClient
        > | null>(null);
        if (!clientRef.current) {
          clientRef.current = AgoraRTC.createClient({
            mode: 'rtc',
            codec: 'vp8',
          });
        }
        return (
          <AgoraRTCProvider client={clientRef.current}>
            {children}
          </AgoraRTCProvider>
        );
      },
    };
  },
  { ssr: false },
);

const SESSION_LIMIT_MS = 10 * 60 * 1000;

export default function LandingPage() {
  const [showConversation, setShowConversation] = useState(false);
  const [scenario, setScenario] = useState<BankScenario>('support');
  const [bankSnapshot, setBankSnapshot] = useState<BankSnapshot | null>(null);
  const bankToken = useRef<string | null>(null);
  const bankSessionId = useRef<string | null>(null);
  const [bankBusy, setBankBusy] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const acceptSnapshot = useCallback((next: BankSnapshot) => {
    if (next.sessionId !== bankSessionId.current) return;
    setBankSnapshot(previous => previous && previous.sessionId === next.sessionId && previous.revision > next.revision ? previous : next);
  }, []);
  const ui = useScenarioUi();
  const [buildOpen, setBuildOpen] = useState(false);
  const buildTrigger = useRef<HTMLButtonElement>(null);

  const openBuild: React.MouseEventHandler<HTMLButtonElement> = (event) => {
    buildTrigger.current = event.currentTarget;
    setBuildOpen(true);
  };

  const restoreBuildFocus = (event: Event) => {
    if (buildTrigger.current?.isConnected) {
      event.preventDefault();
      buildTrigger.current.focus();
    }
  };
  const endSession = ui.end;
  const [endedByTimeout, setEndedByTimeout] = useState(false);
  const [sessionTimeRemaining, setSessionTimeRemaining] = useState(SESSION_LIMIT_MS / 1000);
  const [ending, setEnding] = useState(false);
  const stopInFlight = useRef(false);

  // Preload heavy modules on mount so they're already cached when the user
  // clicks "Try it Now" — eliminates the ~1.8s dynamic-import delay.
  useEffect(() => {
    import('agora-rtc-react').catch(() => {});
    import('agora-rtm').catch(() => {});
  }, []);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agoraData, setAgoraData] = useState<AgoraTokenData | null>(null);
  const [rtmClient, setRtmClient] = useState<RTMClient | null>(null);
  const [agentJoinError, setAgentJoinError] = useState(false);

  const handleStartConversation = async () => {
    if (isLoading || showConversation) return;
    setEndedByTimeout(false);
    setSessionTimeRemaining(SESSION_LIMIT_MS / 1000);
    setIsLoading(true);
    ui.start();
    setError(null);
    setAgentJoinError(false);
    let startingRtm: RTMClient | null = null;

    try {
      if (bankToken.current) {
        const previous = await fetch('/api/bank/session', { method: 'DELETE', headers: { 'x-demo-session': bankToken.current } });
        if (!previous.ok && previous.status !== 401) {
          const details = await previous.json();
          throw new Error(details.error || 'The previous call is still active. End it before starting again.');
        }
      }
      const bankResponse = await fetch('/api/bank/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scenario }) });
      const bank = await bankResponse.json();
      if (!bankResponse.ok) throw new Error(bank.error || 'Could not prepare demo session.');
      bankToken.current = bank.sessionToken;
      bankSessionId.current = bank.snapshot.sessionId;
      setBankSnapshot(bank.snapshot);
      setBankError(null);
      // 1. Fetch RTC token + channel
      // console.log('Fetching Agora token...');
      const agoraResponse = await fetch('/api/generate-agora-token', { headers: { 'x-demo-session': bank.sessionToken } });
      const responseData = await agoraResponse.json();
      // console.log('Agora token response: uid =', responseData.uid, 'channel =', responseData.channel);

      if (!agoraResponse.ok) {
        throw new Error(
          `Failed to generate Agora token: ${JSON.stringify(responseData)}`,
        );
      }

      // Subscribe to state updates before inviting the agent. If setup fails,
      // do not leave an apparently active session with no assistant.
      const { default: AgoraRTM } = await import('agora-rtm');
      const client = new AgoraRTM.RTM(process.env.NEXT_PUBLIC_AGORA_APP_ID!, responseData.uid);
      startingRtm = client;
      const ready = client.login({ token: responseData.token }).then(async () => {
        await client.subscribe(responseData.channel);
        return client;
      });
      const [agentData, rtm] = await Promise.all([
        ready.then(async () => {
          try {
            const invite = await fetch('/api/invite-agent', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ requester_id: responseData.uid, channel_name: responseData.channel, bankSessionToken: bank.sessionToken } as ClientStartRequest),
            });
            const agent = await invite.json() as AgentResponse & { error?: string };
            if (!invite.ok || !agent.agent_uid || !agent.agent_id) {
              setAgentJoinError(true);
              throw new Error(agent.error || 'The assistant could not start.');
            }
            return agent;
          } catch (cause) {
            const err = cause instanceof Error ? cause : new Error('The assistant could not start.');
            console.error('Failed to start conversation with agent:', err);
            throw err;
          }
        }),
        ready,
      ]);

      // 3. All dependencies ready — store state and show conversation
      setRtmClient(rtm);
      setAgoraData({
        ...responseData,
        agentId: agentData?.agent_id,
        agentUid: agentData?.agent_uid,
        startedAt: Date.now(),
      });
      setShowConversation(true);
      startingRtm = null;
    } catch (err) {
      await startingRtm?.logout().catch(() => {});
      setError(err instanceof Error ? err.message : 'The assistant could not start. Please try again.');
      console.error('Error starting conversation:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTokenWillExpire = useCallback(
    async (_uid: string): Promise<AgoraRenewalTokens> => {
      try {
        const channel = agoraData?.channel;
        if (!channel) {
          throw new Error('Missing channel for token renewal');
        }

        // The server derives both token subjects from this session binding.
        // Browser-provided UID/channel overrides are not accepted.
        const response = await fetch('/api/generate-agora-token', { headers: { 'x-demo-session': bankToken.current ?? '' } });
        const data = await response.json();
        if (!response.ok) throw new Error('Failed to generate renewal tokens');
        return { rtcToken: data.token, rtmToken: data.token };
      } catch (error) {
        console.error('Error renewing token:', error);
        throw error;
      }
    },
    [agoraData],
  );

  const handleEndConversation = useCallback(async () => {
    if (stopInFlight.current) return;
    stopInFlight.current = true;
    setEnding(true);
    setError(null);
    try {
      if (agoraData?.agentId) {
        const response = await fetch('/api/stop-conversation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ agent_id: agoraData.agentId, bankSessionToken: bankToken.current }),
        });
        const result = await response.json();
        if (!response.ok || result.success !== true)
          throw new Error('Agent stop failed');
      }
      await rtmClient
        ?.logout()
        .catch((err) => console.error('RTM logout error:', err));
      setRtmClient(null);
      setAgoraData(null);
      setShowConversation(false);
      setEndedByTimeout(
        agoraData?.startedAt != null &&
          Date.now() >= agoraData.startedAt + SESSION_LIMIT_MS,
      );
      endSession();
    } catch (err) {
      console.error('Error ending voice session:', err);
      setError(
        'Could not end the conversation. Your session is still open. Try ending it again.',
      );
    } finally {
      stopInFlight.current = false;
      setEnding(false);
    }
  }, [agoraData, rtmClient, endSession]);

  useEffect(() => {
    if (!showConversation || agoraData?.startedAt == null) return;

    const deadline = agoraData.startedAt + SESSION_LIMIT_MS;
    let nextAttemptAt = deadline;
    const checkDeadline = () => {
      const now = Date.now();
      setSessionTimeRemaining(Math.max(0, Math.ceil((deadline - now) / 1000)));
      if (now < nextAttemptAt || stopInFlight.current) return;
      // Retry failed stops without flooding the endpoint. Wall time also
      // catches overdue sessions when a background tab becomes active again.
      nextAttemptAt = now + 5000;
      void handleEndConversation();
    };
    const timer = window.setInterval(checkDeadline, 1000);
    document.addEventListener('visibilitychange', checkDeadline);
    window.addEventListener('focus', checkDeadline);
    checkDeadline();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkDeadline);
      window.removeEventListener('focus', checkDeadline);
    };
  }, [showConversation, agoraData, handleEndConversation]);

  const refreshBank = useCallback(async () => {
    const token = bankToken.current;
    if (!token) return;
    try {
      const response = await fetch('/api/bank/state', { headers: { 'x-demo-session': token } });
      const data = await response.json();
      if (bankToken.current !== token) return;
      if (response.ok) acceptSnapshot(data.snapshot);
      else setBankError(data.error || 'The demo state is unavailable. End this call and start a new demo.');
    } catch {
      if (bankToken.current === token) setBankError('Could not refresh your demo state. Reconnect or try a screen action.');
    }
  }, [acceptSnapshot]);

  // Use a credentialed fetch so the session token never goes into a URL.
  // Every event, including the initial one after reconnect, invalidates the snapshot.
  useEffect(() => {
    const token = bankToken.current;
    if (!rtmClient || !token) return;
    const headers = { 'x-demo-session': token, Accept: 'text/event-stream' };
    const controller = new AbortController();
    const { signal } = controller;
    let retry: number | undefined;
    let backoff = 1000;
    async function watch() {
      try {
        const response = await fetch('/api/bank/state', { headers, signal });
        if (response.status === 204 || response.status === 401) return;
        if (!response.ok || !response.body) throw new Error('State stream unavailable');
        const reader = response.body.getReader();
        while (!signal.aborted) {
          const { done } = await reader.read();
          if (done) break;
          backoff = 1000;
          if (bankToken.current === token) await refreshBank();
        }
      } catch { /* Keep the turn-based recovery path available while reconnecting. */ }
      if (!signal.aborted && bankToken.current === token) {
        retry = window.setTimeout(watch, backoff);
        backoff = Math.min(backoff * 2, 15000);
      }
    }
    void watch();
    return () => {
      controller.abort();
      window.clearTimeout(retry);
    };
  }, [rtmClient, refreshBank]);

  // Turn transitions still recover dropped notifications.
  useEffect(() => {
    if (rtmClient && (ui.activity.state === 'speaking' || ui.activity.state === 'listening')) {
      void refreshBank();
    }
  }, [rtmClient, ui.activity.state, refreshBank]);

  const reviewExpiry = bankSnapshot?.pendingReview?.expiresAt;
  useEffect(() => {
    if (!rtmClient || !reviewExpiry) return;
    const timer = window.setTimeout(refreshBank, Math.max(0, reviewExpiry - Date.now()) + 100);
    return () => window.clearTimeout(timer);
  }, [rtmClient, reviewExpiry, refreshBank]);

  useEffect(() => {
    if (!rtmClient || !bankToken.current) return;
    const token = bankToken.current;
    const onMessage = (event: { message: string | Uint8Array; publisher: string; channelName: string }) => {
      if (event.publisher !== 'bank-server' || event.channelName !== agoraData?.channel) return;
      try {
        const data = JSON.parse(typeof event.message === 'string' ? event.message : new TextDecoder().decode(event.message));
        if (data.type === 'bank.state' && data.snapshot && bankToken.current === token) acceptSnapshot(data.snapshot);
      } catch { /* Other Agora messages are handled by the voice toolkit. */ }
    };
    rtmClient.addEventListener('message', onMessage);
    const onLinkState = (event: { currentState: string }) => { if (event.currentState === 'CONNECTED') void refreshBank(); };
    rtmClient.addEventListener('linkState', onLinkState);
    void refreshBank();
    return () => { rtmClient.removeEventListener('message', onMessage); rtmClient.removeEventListener('linkState', onLinkState); };
  }, [rtmClient, acceptSnapshot, agoraData?.channel, refreshBank]);

  const handleBankAction = async (tool: string, args: Record<string, unknown> = {}) => {
    const token = bankToken.current;
    if (!token || bankBusy || !showConversation) return;
    setBankBusy(true); setBankError(null);
    try {
      const response = await fetch('/api/bank/actions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-demo-session': token }, body: JSON.stringify({ tool, args }) });
      const result = await response.json() as BankResult & { error?: string };
      if (bankToken.current !== token) return;
      if (result.snapshot) acceptSnapshot(result.snapshot);
      if (response.status === 409) await refreshBank();
      // A failed third check changes the session for both the browser and the agent.
      if (!response.ok || (!result.ok && result.code !== 'locked_out')) {
        throw new Error(result.error || result.message || 'That action could not complete.');
      }
      if (agoraData?.agentUid) {
        try {
          const { AgoraVoiceAI, ChatMessageType, ChatMessagePriority } = await import('agora-agent-client-toolkit');
          const event = tool === 'confirm_bank_action' ? `Review ${result.code}` : `Screen action ${result.code}`;
          await AgoraVoiceAI.getInstance().sendText(agoraData.agentUid, {
            messageType: ChatMessageType.TEXT,
            priority: ChatMessagePriority.APPEND,
            responseInterruptable: true,
            text: `Screen notification. ${event} (revision ${result.snapshot.revision}). Call get_session_state and acknowledge the latest result.`,
          });
        } catch { setBankError('The screen action completed, but the assistant could not be notified. Tell it to check your current demo state.'); }
      }
    } catch (err) { if (bankToken.current === token) setBankError(err instanceof Error ? err.message : 'Could not complete that action.'); }
    finally { setBankBusy(false); }
  };

  return (
    <ScenarioShell scenario={scenario} onScenario={setScenario} bank={bankSnapshot ? <BankWorkspace snapshot={bankSnapshot} onAction={handleBankAction} busy={bankBusy} error={bankError} ended={!showConversation} /> : null} ui={ui} active={showConversation} loading={isLoading} error={error} disabled={false} onStart={handleStartConversation} endedByTimeout={endedByTimeout}
      onBuild={openBuild} buildOpen={buildOpen} onBuildOpenChange={setBuildOpen} onCloseBuildAutoFocus={restoreBuildFocus}
    >
      {agentJoinError && <p role="alert">The assistant could not connect. End this session and try again.</p>}
      {error && <p className="demo-workspace-fallback" role="alert">{error}</p>}
      {showConversation && agoraData && rtmClient && <Suspense fallback={<LoadingSkeleton />}><ErrorBoundary><AgoraProvider>
        <ConversationComponent agoraData={agoraData} rtmClient={rtmClient} onTokenWillExpire={handleTokenWillExpire} onEndConversation={handleEndConversation}
          onBuild={openBuild}
          onActivityChange={ui.setActivity} onInspectionChange={ui.setInspection} ending={ending} sessionTimeRemaining={sessionTimeRemaining}
          startupError={agentJoinError ? "The assistant could not connect. End this session and try again." : undefined} />
      </AgoraProvider></ErrorBoundary></Suspense>}
    </ScenarioShell>
  );
}


function useScenarioUi() {
  const [activity, setActivity] = useState<AgentSignalSnapshot>({ state: 'idle', micEnabled: false });
  const [inspection, setInspection] = useState<InspectionSnapshot>(EMPTY_INSPECTION);
  const [outcome, setOutcome] = useState('');
  const start = useCallback(() => {
    setActivity({ state: 'connecting', micEnabled: false });
    setInspection({ ...EMPTY_INSPECTION, lifecycle: 'starting', startedAt: Date.now() });
    setOutcome('');
  }, []);
  const end = useCallback(() => {
    setActivity({ state: 'ended', micEnabled: false });
    setInspection(previous => ({ ...previous, lifecycle: 'ended', endedAt: Date.now(), agentState: 'ended', microphoneState: null, transport: 'DISCONNECTED' }));
  }, []);
  return { activity, setActivity, inspection, setInspection, outcome, setOutcome, start, end };
}

type ScenarioUi = ReturnType<typeof useScenarioUi>;

function ScenarioShell({ scenario: selectedScenario, onScenario, bank, ui, active, loading, error, disabled = false, onStart, onBuild, buildOpen, onBuildOpenChange, onCloseBuildAutoFocus, children, business, endedByTimeout = false }: {
  scenario: BankScenario;
  onScenario: (scenario: BankScenario) => void;
  bank: ReactNode;
  ui: ScenarioUi;
  active: boolean;
  loading: boolean;
  error: string | null;
  disabled?: boolean;
  onStart: () => void;
  onBuild: React.MouseEventHandler<HTMLButtonElement>;
  buildOpen: boolean;
  onBuildOpenChange: (open: boolean) => void;
  onCloseBuildAutoFocus: (event: Event) => void;
  children: ReactNode;
  business?: ReactNode;
  endedByTimeout?: boolean;
}) {
  const scenario = getScenarioPresentation();
  const [feedbackPlacement, setFeedbackPlacement] = useState<'pre_call' | 'header' | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const activity: AgentSignalSnapshot = !active && error
    ? { state: 'error', micEnabled: false }
    : loading ? { state: 'connecting', micEnabled: false } : ui.activity;
  const inspection: InspectionSnapshot = !active && error
    ? { ...ui.inspection, lifecycle: 'error', agentState: 'error', events: [...ui.inspection.events, { id: 'session-error', time: ui.inspection.startedAt ?? 0, kind: 'error', label: 'Session needs attention', detail: error }] }
    : ui.inspection;
  return (
    <div className="demo-shell bank-shell">
      <Dialog>
        <ScenarioIdentity
          scenario={scenario}
          onInspect={() => setInspectorOpen(true)}
          onFeedback={() => setFeedbackPlacement('header')}
        />
        <ScenarioFaq />
      </Dialog>
      <Dialog open={feedbackPlacement !== null} onOpenChange={open => { if (!open) setFeedbackPlacement(null); }}>
        {feedbackPlacement ? <FeedbackDrawer placement={feedbackPlacement} hadSession={active || inspection.lifecycle === 'ended'} /> : null}
      </Dialog>
      <ConversationWorkspace scenario={scenario} activity={activity} inspection={inspection} voice={active ? children : undefined}>
        {active ? bank : inspection.lifecycle === 'ended' ? (
          <section className="demo-session demo-session-ended">
            <div className="demo-session-heading">
              <div>
                <h2>Session ended.</h2>
                {endedByTimeout && (
                  <p className="demo-note" role="status">
                    Your 10-minute session has ended. Start again to continue.
                  </p>
                )}
              </div>
            </div>
            {bank}
            <div className="demo-ended-actions">
              <Button variant="outline" disabled={disabled || loading} onClick={onStart}>Start again</Button>
              <Button onClick={onBuild}>Build Now</Button>
            </div>
            <PostCallFeedback />
          </section>
        ) : (
          <BankWelcome onRequestUseCase={() => setFeedbackPlacement('pre_call')} scenario={selectedScenario} onScenario={onScenario} loading={loading} error={error} onStart={onStart} onBuild={onBuild} />
        )}
      </ConversationWorkspace>
      {business ? <section className="demo-business" aria-label={`${scenario.name} details`}>{business}</section> : null}
      <ScenarioInspector scenario={scenario} snapshot={inspection} outcome={ui.outcome} onOutcomeChange={ui.setOutcome} open={inspectorOpen} onOpenChange={setInspectorOpen} />
      <DeveloperGuide scenario={scenario} open={buildOpen} onOpenChange={onBuildOpenChange} onCloseAutoFocus={onCloseBuildAutoFocus} />
    </div>
  );
}
