import { builtinModels } from "@earendil-works/pi-ai/providers/all";
import type { ModelRef } from "@earendil-works/pi-durable";
import { freeaiProvider } from "@lecit/adapters";

export function modelsFor({ provider, modelId }: ModelRef) {
  const models = builtinModels();
  if (provider === "freeai") models.setProvider(freeaiProvider(modelId));
  if (!models.getModel(provider, modelId)) throw new Error(`Unknown model ${provider}/${modelId}`);
  return models;
}
