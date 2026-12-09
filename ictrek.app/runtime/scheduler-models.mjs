const normalized = value => String(value).trim().toLowerCase().replace(/^\/?(?:v1\/)?/, '').replaceAll('-', '_');

/** Model kinds that cannot serve a Session request. */
const NON_CHAT_KINDS = new Set(['embedding', 'rerank', 'tts', 'asr', 'ocr', 'image_generation', 'video_structure', 'decision']);

const THINKING_ORDER = ['off', 'on', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

function schedulerReasoning(row, api) {
  const prefix = String(row.upstream_id ?? '');
  const ollama = prefix.startsWith('v-scheduler/ollama-') || prefix.startsWith('ollama-node-') || row.upstream_source === 'ollama-node';
  const control = row.reasoning_control;
  const choices = control?.format === 'openai' && api !== 'anthropic-messages'
    ? THINKING_ORDER.filter(level => {
      const wire = control.efforts?.[level];
      return wire === null ? level === 'off' : typeof wire === 'string' && /^\S{1,32}$/.test(wire);
    })
    : [];
  // Ollama 的档位以实际能力声明为准，旧目录或非思考模型不能继承型号猜测的档位。
  if (!choices.some(level => level !== 'off')) {
    return ollama ? { values: ['off'], map: '{}' } : undefined;
  }
  const values = choices.filter(level => level !== control.default);
  if (choices.includes(control.default)) values.push(control.default);
  const map = choices.reduceRight((fallback, level) => {
    const wire = control.efforts[level];
    const fields = wire === null ? {} : api === 'openai-responses'
      ? { reasoning: { effort: wire } }
      : { reasoning_effort: wire };
    return `reasoningLevel == ${JSON.stringify(level)} ? ${JSON.stringify(fields)} : (${fallback})`;
  }, '{}');
  return { values, map };
}

/** Select a supported wire API from declared endpoints, then capabilities. */
export function schedulerModels(payload) {
  if (!payload || !Array.isArray(payload.models)) throw new Error('Invalid V-Scheduler model catalog');
  return payload.models.flatMap(row => {
    const endpoints = (row.endpoints ?? []).map(normalized);
    const capabilities = (row.capabilities ?? []).map(normalized);
    const kind = normalized(row.kind);
    // OCR, embedding, rerank, speech and media models belong to their own
    // settings; the conversation model picker must not offer them.
    if (NON_CHAT_KINDS.has(kind)) return [];
    const upstream = `${row.upstream_id ?? ''} ${row.upstream_name ?? ''} ${row.upstream_source ?? ''}`.toLowerCase();
    if (upstream.includes('v-lens') || upstream.includes('ocr')) return [];
    if (capabilities.includes('ocr') || endpoints.includes('ocr')) return [];
    let api;
    if (endpoints.some(e => ['chat', 'chat/completions', 'chat_completions'].includes(e))) api = 'openai-chat-completions';
    else if (endpoints.some(e => ['responses', 'response'].includes(e))) api = 'openai-responses';
    else if (endpoints.some(e => ['messages', 'message', 'anthropic_messages', 'anthropic/messages'].includes(e))) api = 'anthropic-messages';
    else if (!endpoints.length && (capabilities.some(c => ['chat', 'completion', 'completions', 'generate', 'generation', 'tools', 'thinking'].includes(c))
      || !capabilities.length && ['chat', 'completion', 'completions'].includes(normalized(row.kind)))) api = 'openai-chat-completions';
    // An upstream-routed model of undeclared kind is still a chat model: the
    // scheduler answers it through its upstream, so inference works even
    // though neither endpoints nor capabilities say anything usable.
    else if (!endpoints.length && !capabilities.length && normalized(row.kind) === 'unknown' && row.upstream_id) api = 'openai-chat-completions';
    const id = row.qualified ?? row.id;
    if (!api || typeof id !== 'string' || !id) return [];
    const reasoningLevel = schedulerReasoning(row, api);
    return [{ id, name: row.name ?? id, api, vision: capabilities.includes('vision'), ...(reasoningLevel ? { reasoningLevel } : {}) }];
  });
}
