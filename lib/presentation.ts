import type { ScenarioPresentation } from '@/types/presentation';
export type { ScenarioPresentation } from '@/types/presentation';

export const presentation: ScenarioPresentation = {
  "id": "financial-verification",
  "name": "Bank Card Support Assistant",
  "purpose": "Card services and fraud alerts",
  "summary": "Review a charge, protect a card, or prepare for a trip.",
  "featuresHeading": "In this conversation",
  "features": [
    {
      "icon": "shieldCheck",
      "title": "Demo identity check"
    },
    {
      "icon": "creditCard",
      "title": "Review a transaction"
    },
    {
      "icon": "lockKeyhole",
      "title": "Card controls"
    }
  ],
  "builtWith": [
    "Agora Conversational AI",
    "Agents SDK",
    "Next.js"
  ],
  "startLabel": "Start card support",
  "boundaryShort": "Fictional bank. Real tool flow. No real accounts or money.",
  "outcomes": [
    {
      "id": "helpful",
      "label": "The conversation helped"
    },
    {
      "id": "needs-guidance",
      "label": "I need more guidance"
    }
  ],
  "developer": {
    "runCommand": "pnpm install --frozen-lockfile\npnpm run doctor\npnpm dev:voice",
    "configurationNote": "Enable Conversational AI and RTM. Install cloudflared (brew install cloudflared on macOS). The voice command opens a temporary tunnel for tool callbacks only. To use your own HTTPS origin, set AGENT_TOOL_SERVER_URL instead.",
    "assistantPrompt": "Help me run the local Bank Card Support Assistant demo from this repository. Read README.md and RECIPE.md. Use Node.js 24 and pnpm 9.15.9. Help me configure my own Agora project in .env.local, keeping the App Certificate server-side. Enable Conversational AI and RTM. Run the documented local verification. Use pnpm dev:voice with cloudflared for a temporary tool-only tunnel or my configured HTTPS callback origin. For the voice check, try this request and then correct one detail: I would like to practice reporting an unfamiliar card charge. Report which checks ran.",
    "docsUrl": "https://docs.agora.io/en/ai/build/build-server-client",
    "sdkUrl": "https://github.com/AgoraIO/agora-agents-ts",
    "consoleUrl": "https://console.agora.io/",
    "cliUrl": "https://github.com/AgoraIO/cli",
    "extensionPoints": [
      {
        "title": "Change the conversation",
        "path": "lib/agent-config.ts"
      },
      {
        "title": "Choose models and voice",
        "path": "lib/runtime-profile.ts"
      },
      {
        "title": "Adapt scenario UI copy",
        "path": "lib/presentation.ts"
      }
    ],
    "createCommand": "npx agora-financial-verification-demo@latest my-app\ncd my-app",
    "testRequest": "I would like to practice reporting an unfamiliar card charge."
  }
};

export function getScenarioPresentation(): ScenarioPresentation { return presentation; }

export const bankWelcome = {
  support: {
    name: 'Card support',
    description: 'Ask Maple Harbor Bank’s voice assistant about a charge, a lost card, or a trip.',
    start: 'Talk to card support',
    prompt: 'Try saying',
    examples: [
      { icon: 'ReceiptText', title: 'Review a charge', phrase: 'Can you walk me through my recent charges?' },
      { icon: 'LockKeyhole', title: 'Lock a lost card', phrase: 'I lost my card. Can you lock it?' },
      { icon: 'Plane', title: 'Add a travel notice', phrase: 'I’m going to Portugal next week.' },
    ],
  },
  'fraud-alert': {
    name: 'Fraud alert',
    description: 'The assistant starts a simulated call in your browser to review a flagged purchase.',
    start: 'Try the fraud alert',
    prompt: 'When the assistant asks about the purchase',
    examples: [
      { icon: 'Store', title: 'Check the merchant', phrase: 'How does it appear on my statement?' },
      { icon: 'Check', title: 'Recognize the charge', phrase: 'Yes, I made that purchase.' },
      { icon: 'ShieldQuestion', title: 'Report a problem', phrase: 'That wasn’t me. Please lock my card and open a case.' },
    ],
  },
} as const;
