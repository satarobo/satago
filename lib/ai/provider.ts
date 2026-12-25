import Anthropic from '@anthropic-ai/sdk';
import { AI } from '@/config/business';
import { providerConfig } from '../keys';
import { runCli } from './cli';
import { getSetting } from '../settings';

export type ProviderMode = 'none' | 'test' | 'live' | 'cli';
export type Completion = { text: string; inputTokens: number; outputTokens: number; model: string };

export async function providerMode(): Promise<ProviderMode> {
  return getSetting<ProviderMode>('ai_provider_mode', 'none');
}
export const liveKeyPresent = () => Boolean(providerConfig().anthropicApiKey);

export function costUsd(model: string, inputTokens: number, outputTokens: number) {
  const p = AI.prices[model] ?? AI.prices[AI.defaultModel];
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}
/** Ước tính trần chi phí một lượt chạy (token vào ước theo ký tự, token ra lấy mức tối đa). */
export const estimateMaxCost = (model: string, chars: number) => costUsd(model, Math.ceil(chars / 2), AI.maxOutputTokens);

export class ProviderError extends Error {
  constructor(message: string, public retryable: boolean) { super(message); }
}

export async function complete(args: { model: string; system: string; user: string; schema: Record<string, unknown> }): Promise<Completion> {
  if ((await providerMode()) === 'cli') {
    const r = await runCli(args).catch((e) => { throw new ProviderError((e as Error).message, true); });
    return { text: JSON.stringify(r.value), inputTokens: r.inputTokens, outputTokens: r.outputTokens, model: args.model };
  }
  const apiKey = providerConfig().anthropicApiKey;
  if (!apiKey) throw new ProviderError('Chưa có khoá API (ANTHROPIC_API_KEY hoặc .data/providers.json).', false);
  const client = new Anthropic({ apiKey, maxRetries: 2, timeout: 240_000 });
  try {
    const request: any = {
      model: args.model, max_tokens: AI.maxOutputTokens, system: args.system, messages: [{ role: 'user', content: args.user }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: args.schema } },
      // Nếu bộ lọc an toàn từ chối, máy chủ tự chạy lại trên mô hình dự phòng.
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    };
    const res: any = await client.beta.messages.create(request);
    if (res.stop_reason !== 'end_turn') throw new ProviderError(`Mô hình dừng bất thường: ${res.stop_reason}.`, res.stop_reason === 'schema_enforcement_failed');
    const text = res.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
    return { text, inputTokens: res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0), outputTokens: res.usage.output_tokens, model: res.model };
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new ProviderError('Khoá API không hợp lệ.', false);
    if (e instanceof Anthropic.BadRequestError) throw new ProviderError(`Yêu cầu bị từ chối: ${e.message}`, false);
    if (e instanceof Anthropic.RateLimitError) throw new ProviderError('Vượt giới hạn tần suất, sẽ thử lại.', true);
    if (e instanceof Anthropic.APIError) throw new ProviderError(`Lỗi dịch vụ AI (${e.status}).`, true);
    throw new ProviderError((e as Error).message, true);
  }
}
