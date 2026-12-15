export type BankScenario = 'support' | 'fraud-alert';
export type DemoCustomer = { name: string; dateOfBirth: string; cardLastFour: string };
export type BankTransaction = {
    id: string;
    merchant: string;
    descriptor: string;
    category: string;
    location: string;
    amount: number;
    currency: 'USD';
    date: string;
    flagged: boolean;
    response: 'unreviewed' | 'recognized' | 'unrecognized';
};
export type BankActionKind = 'lock_card' | 'lock_card_and_open_case' | 'set_travel_notice' | 'request_specialist_handoff';
export type BankReview = {
    id: string;
    revision: number;
    kind: BankActionKind;
    summary: string;
    args: Record<string, string>;
    expiresAt: number;
};
export type BankSnapshot = {
    sessionId: string;
    demoCustomer: DemoCustomer;
    fixtureLabel: string;
    scenario: BankScenario;
    revision: number;
    expiresAt: number;
    verification: {
        status: 'unverified' | 'verified' | 'locked-out';
        attemptsRemaining: number;
    };
    card: {
        lastFour: string;
        holder: string;
        status: 'active' | 'locked';
    } | null;
    transactions: BankTransaction[];
    selectedTransactionId: string | null;
    travelNotice: {
        destination: string;
        returnDate: string;
    } | null;
    case: {
        reference: string;
        transactionId: string;
        status: 'open';
    } | null;
    handoff: {
        reference: string;
        queue: string;
        reason: string;
        summary: string;
    } | null;
    pendingReview: BankReview | null;
};
export type BankResult = {
    ok: boolean;
    code: string;
    verificationStatus: BankSnapshot['verification']['status'];
    message: string;
    snapshot: BankSnapshot;
    reviewStatus?: 'pending' | 'completed' | 'declined' | 'none';
    actionKind?: BankActionKind;
    uiNotified?: boolean;
};
