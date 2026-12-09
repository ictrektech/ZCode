import {
  createServerHostServices,
  createTopicResourcePeers,
  getAppConfigDir,
  IProviderSettingsService,
} from "@zcode/services/node";
import {
  materializeBundledZCodeBuiltinProviderConfig,
  readBundledZCodeBuiltinProviderConfig,
} from "./bundledZCodeBuiltinProviderConfig.js";
import { createHttpServer, resolveHttpServerId } from "./http.js";

type SchedulerApi = "openai-chat-completions" | "openai-responses" | "anthropic-messages";
type SchedulerModel = {
  id: string;
  api: SchedulerApi;
  vision: boolean;
  reasoningLevel?: { values: string[]; map: string };
};

const schedulerProviders: Record<SchedulerApi, string> = {
  "openai-chat-completions": "V-Scheduler",
  "openai-responses": "V-Scheduler (Responses)",
  "anthropic-messages": "V-Scheduler (Anthropic)",
};

function isSchedulerModel(value: unknown): value is SchedulerModel {
  if (!value || typeof value !== "object") return false;
  const model = value as Partial<SchedulerModel>;
  return typeof model.id === "string" && model.id.length > 0 &&
    typeof model.api === "string" && Object.hasOwn(schedulerProviders, model.api) &&
    typeof model.vision === "boolean" &&
    (model.reasoningLevel === undefined || (
      model.reasoningLevel !== null && Array.isArray(model.reasoningLevel.values) &&
      model.reasoningLevel.values.length > 0 &&
      model.reasoningLevel.values.every((level) => typeof level === "string") &&
      typeof model.reasoningLevel.map === "string"
    ));
}

async function synchronizeScheduler(
  settings: IProviderSettingsService,
  origin: string,
  key: string,
): Promise<void> {
  const baseUrl = `${origin}/v1`;
  const response = await fetch(`${baseUrl}/models`, {
    headers: { authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(16_000),
    redirect: "error",
  });
  if (!response.ok) return;
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object" || !("data" in payload)) return;
  const models = payload.data;
  if (!Array.isArray(models) || !models.every(isSchedulerModel)) return;

  let view = await settings.getView();
  for (const [api, providerName] of Object.entries(schedulerProviders) as [SchedulerApi, string][]) {
    const available = new Map(models.filter(model => model.api === api).map(model => [model.id, model]));
    const existing = view.providers.find(provider =>
      provider.effectiveConfig.api?.type === api &&
      provider.effectiveConfig.api.baseUrl === baseUrl,
    );
    if (!existing && available.size === 0) continue;
    const access = { type: "api-key" as const, apiKey: key };
    const config = { api: { type: api, baseUrl }, access };
    let providerId = existing?.providerId;
    if (!providerId) {
      const created = await settings.createPersonalProvider({ providerName, initialConfig: config });
      providerId = created.providerId;
      view = created.view;
    }
    const oldAccess = existing?.effectiveConfig.access;
    if (existing && (oldAccess?.type !== "api-key" || oldAccess.apiKey !== key)) {
      view = await settings.savePersonalProviderOverlay(providerId, config);
    }
    for (const model of existing?.models ?? []) {
      const current = available.get(model.modelId);
      if (!current) {
        view = await settings.deletePersonalModel(providerId, model.modelId);
        continue;
      }
      const reasoning = current.reasoningLevel;
      const personal = model.personalExactConfig;
      const previous = personal?.optionSpecs?.reasoningLevel;
      if (reasoning && (
        reasoning.map !== previous?.map ||
        JSON.stringify(reasoning.values) !== JSON.stringify(previous?.values)
      )) {
        // 仅刷新 Scheduler 声明的思考档位，其他个人模型设置按原配置保留。
        view = await settings.savePersonalModelDraft({
          providerId,
          originalModelId: model.modelId,
          nextModelId: model.modelId,
          personalConfig: {
            ...personal,
            optionSpecs: { ...personal?.optionSpecs, reasoningLevel: reasoning },
          },
          useRecommendedConfig: model.useRecommendedConfig,
          basedOnRevision: view.revision,
        });
      }
      available.delete(model.modelId);
    }
    for (const model of available.values()) {
      view = await settings.addPersonalModel(providerId, model.id, {
        enabled: true,
        properties: { inputFormat: { supportsImage: model.vision } },
        ...(model.reasoningLevel ? { optionSpecs: { reasoningLevel: model.reasoningLevel } } : {}),
      }, true);
    }
  }
}

async function main(): Promise<void> {
  const zcodeBuiltinProviderConfigFilePath = await materializeBundledZCodeBuiltinProviderConfig({
    environmentConfigRoot: getAppConfigDir(),
    content: readBundledZCodeBuiltinProviderConfig(),
  });
  const port = Number(process.env["PORT"]) || 3030;
  const host = process.env["ZCODE_SERVER_HOST"]?.trim() || process.env["HOST"]?.trim() || undefined;
  const staticRoot = process.env["ZCODE_WEB_STATIC_ROOT"]?.trim() || undefined;
  const authToken = process.env["ZCODE_SERVER_AUTH_TOKEN"]?.trim() || undefined;
  const capabilityOrigin = process.env["ZCODE_VOS_CAPABILITY_URL"];
  const capabilityKey = process.env["ZCODE_VOS_CAPABILITY"];
  const vosTenant = Boolean(capabilityOrigin && capabilityKey);
  const topicResourcePeers = createTopicResourcePeers();
  const serverId = resolveHttpServerId();
  const { services, workspaceIdentityMapper, migrationFailedPathCount } =
    await createServerHostServices({
      topicResourceRelayChannel: (request) => topicResourcePeers.getChannel(request),
      sourceServerId: serverId,
      zcodeBuiltinProviderConfigFilePath,
      providerProvisioningTargetEnabled: Boolean(authToken) && !vosTenant,
      dedicatedLocalProjects: vosTenant,
    });

  if (capabilityOrigin && capabilityKey) {
    const providerSettings = services.get(IProviderSettingsService);
    const refresh = async () => {
      try {
        await synchronizeScheduler(providerSettings, capabilityOrigin, capabilityKey);
      } catch {
        console.warn("[zcode-server:http] V-Scheduler model synchronization failed");
      } finally {
        setTimeout(() => void refresh(), 60_000).unref();
      }
    };
    void refresh();
  }

  createHttpServer(services, port, {
    serverId,
    ...(!vosTenant ? { workspaceIdentityMapper } : {}),
    migrationFailedPathCount,
    virtualProjects: true,
    topicResourcePeers,
    ...(host ? { host } : {}),
    ...(staticRoot ? { staticRoot, spaFallback: true } : {}),
    ...(authToken ? { authToken, authRequired: true } : {}),
  });
}

void main().catch((error: unknown) => {
  console.error("[zcode-server:http] startup failed", error);
  process.exitCode = 1;
});
