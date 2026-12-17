// Development adapter. Release packaging will manage a bundled runtime and model.
// A fixed loopback URL prevents configuration from redirecting science prompts to a cloud service.
export function ollamaClient(model, fetchImpl = fetch) {
  return async ({ messages, tools, signal }) => {
    // Use a constrained action envelope rather than relying on a model-specific
    // native tool template. The controller still validates every call and result.
    const protocolMessages = messages.map(message => {
      if (message.role === 'tool') return { role: 'user', content: `Tool result for ${message.tool_name}: ${message.content}\nSelect the next action. /no_think` };
      if (message.role === 'assistant' && message.tool_calls?.length) return { role: 'assistant', content: JSON.stringify({ tool: message.tool_calls[0].function.name, arguments: message.tool_calls[0].function.arguments }) };
      return { role: message.role, content: message.content };
    });
    const argumentSchemas=[...new Map(tools.map(t=>[JSON.stringify(t.function.parameters),t.function.parameters])).values()];
    protocolMessages[0].content += `\nUse this JSON action protocol: {"tool":"tool_name","arguments":{}}. Each response must request exactly one tool. Supply exactly the arguments in that tool's parameters schema; use {} for tools with no parameters. Available definitions: ${JSON.stringify(tools)}\n/no_think`;
    const response = await fetchImpl('http://127.0.0.1:11434/api/chat', {
      method: 'POST', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: protocolMessages, format: {
        type: 'object', properties: { tool: { type: 'string', enum: tools.map(t => t.function.name) }, arguments: {anyOf:argumentSchemas} }, required: ['tool', 'arguments'], additionalProperties: false
      }, stream: false, think: false, options: { temperature: 0, num_ctx: 8192, num_predict: 256 } })
    });
    if (!response.ok) throw new Error(`Local inference returned HTTP ${response.status}. Check that ${model} is installed in Ollama.`);
    const reply = await response.json();
    if (!reply.message || reply.message.role !== 'assistant') throw new Error('Local inference returned an invalid assistant message.');
    let action;
    try { action = JSON.parse(reply.message.content); } catch { throw new Error('Local inference returned invalid action JSON.'); }
    if (!tools.some(t => t.function.name === action.tool) || !action.arguments || typeof action.arguments !== 'object' || Array.isArray(action.arguments) || Object.keys(action).some(k => !['tool','arguments'].includes(k))) throw new Error('Local inference returned an invalid action envelope.');
    return { message: { role: 'assistant', content: '', tool_calls: [{ function: { name: action.tool, arguments: action.arguments } }] }, metrics: { promptTokens: reply.prompt_eval_count || 0, outputTokens: reply.eval_count || 0, inferenceNs: reply.eval_duration || 0,tokenUsageReported:Number.isSafeInteger(reply.prompt_eval_count)&&reply.prompt_eval_count>=0&&Number.isSafeInteger(reply.eval_count)&&reply.eval_count>=0 } };
  };
}
