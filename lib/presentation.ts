import type { ScenarioPresentation } from '@/types/presentation';
export type { ScenarioPresentation } from '@/types/presentation';

export const presentation: ScenarioPresentation = {
  "id": "financial-verification",
  "name": "Financial Verification Assistant",
  "purpose": "Use public practice phrases to rehearse a card services conversation.",
  "summary": "Use public practice phrases to rehearse a card services conversation.",
  "featuresHeading": "In this conversation",
  "features": [
    {
      "icon": "shieldCheck",
      "title": "Practice verification"
    },
    {
      "icon": "creditCard",
      "title": "Transaction dispute"
    },
    {
      "icon": "lockKeyhole",
      "title": "Lock request recap"
    }
  ],
  "builtWith": [
    "Agora Conversational AI",
    "Agents SDK",
    "Next.js"
  ],
  "startLabel": "Start the verification demo",
  "boundaryShort": "Voice practice with fictional data. Your result is a spoken draft.",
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
    "runCommand": "pnpm install --frozen-lockfile\npnpm run doctor\npnpm run dev",
    "assistantPrompt": "Help me run the local Financial Verification Assistant demo from this repository. Read README.md and RECIPE.md. Use Node.js 24 and pnpm 9.15.9. Help me configure my own Agora project in .env.local, keeping the App Certificate server-side. Run the documented local verification. For the voice check, try this request and then correct one detail: I would like to practice reporting an unfamiliar card charge. Report which checks ran.",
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
