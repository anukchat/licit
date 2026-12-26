import { envApiKeyAuth } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { createProvider } from "@earendil-works/pi-ai/models";

/** FreeAI's OpenAI-compatible router, serving the one model the configuration names. */
export function freeaiProvider(modelId: string, baseUrl = "https://www.freeai.com/api/v1") {
  return createProvider({
    id: "freeai",
    name: "FreeAI",
    baseUrl,
    auth: { apiKey: envApiKeyAuth("FreeAI token", ["FREEAI_API_KEY"]) },
    models: [
      {
        id: modelId,
        name: modelId,
        api: "openai-completions",
        provider: "freeai",
        baseUrl,
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 128_000,
        maxTokens: 16_000,
        compat: {
          supportsStore: false,
          supportsDeveloperRole: false,
          maxTokensField: "max_tokens",
        },
      },
    ],
    api: openAICompletionsApi(),
  });
}
