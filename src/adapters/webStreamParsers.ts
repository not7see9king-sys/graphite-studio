// Pure browser ReadableStream parsers for live token-by-token AI streaming across
// Ollama (NDJSON), OpenAI-compatible/OpenRouter/Nous/Kimi/HF (SSE), Anthropic (SSE), and Gemini (SSE).
import type { StreamChunk } from './types';

export interface ParsedStreamResult {
  text: string;
  thinking: string;
}

async function consumeLines(
  body: ReadableStream<Uint8Array>,
  onLine: (line: string) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line) onLine(line);
        nl = buffer.indexOf('\n');
      }
    }
    const tail = (buffer + decoder.decode()).trim();
    if (tail) onLine(tail);
  } finally {
    reader.releaseLock();
  }
}

export async function consumeOllamaNdjsonStream(
  body: ReadableStream<Uint8Array>,
  onChunk: (chunk: StreamChunk) => void
): Promise<ParsedStreamResult> {
  let fullText = '';
  let fullThinking = '';

  await consumeLines(body, (line) => {
    try {
      const obj = JSON.parse(line) as {
        message?: { content?: string; thinking?: string };
        done?: boolean;
      };
      const delta = obj.message?.content ?? '';
      const thinkingDelta = obj.message?.thinking ?? '';
      if (delta) fullText += delta;
      if (thinkingDelta) fullThinking += thinkingDelta;
      if (delta || thinkingDelta || obj.done) {
        onChunk({
          delta,
          done: Boolean(obj.done),
          thinkingDelta: thinkingDelta || undefined,
        });
      }
    } catch {
      // Ignore partial or non-JSON keepalive lines
    }
  });

  return { text: fullText, thinking: fullThinking };
}

export async function consumeOpenAiSseStream(
  body: ReadableStream<Uint8Array>,
  onChunk: (chunk: StreamChunk) => void
): Promise<ParsedStreamResult> {
  let fullText = '';
  let fullThinking = '';

  await consumeLines(body, (line) => {
    if (!line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    try {
      const obj = JSON.parse(payload) as {
        choices?: Array<{
          delta?: {
            content?: string | null;
            reasoning_content?: string | null;
            reasoning?: string | null;
          };
          finish_reason?: string | null;
        }>;
      };
      const choice = obj.choices?.[0];
      const delta = choice?.delta?.content ?? '';
      const thinkingDelta = choice?.delta?.reasoning_content ?? choice?.delta?.reasoning ?? '';
      if (delta) fullText += delta;
      if (thinkingDelta) fullThinking += thinkingDelta;
      if (delta || thinkingDelta) {
        onChunk({
          delta,
          done: false,
          thinkingDelta: thinkingDelta || undefined,
        });
      }
    } catch {
      // Ignore keepalive / comment lines
    }
  });

  onChunk({ delta: '', done: true });
  return { text: fullText, thinking: fullThinking };
}

export async function consumeAnthropicSseStream(
  body: ReadableStream<Uint8Array>,
  onChunk: (chunk: StreamChunk) => void
): Promise<ParsedStreamResult> {
  let fullText = '';
  let fullThinking = '';

  await consumeLines(body, (line) => {
    if (!line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    try {
      const obj = JSON.parse(payload) as {
        type?: string;
        delta?: { type?: string; text?: string; thinking?: string };
      };
      if (obj.type === 'content_block_delta') {
        const delta = obj.delta?.type === 'text_delta' ? (obj.delta.text ?? '') : '';
        const thinkingDelta = obj.delta?.type === 'thinking_delta' ? (obj.delta.thinking ?? '') : '';
        if (delta) fullText += delta;
        if (thinkingDelta) fullThinking += thinkingDelta;
        if (delta || thinkingDelta) {
          onChunk({
            delta,
            done: false,
            thinkingDelta: thinkingDelta || undefined,
          });
        }
      }
    } catch {
      // Ignore non-JSON SSE control frames
    }
  });

  onChunk({ delta: '', done: true });
  return { text: fullText, thinking: fullThinking };
}

export async function consumeGeminiSseStream(
  body: ReadableStream<Uint8Array>,
  onChunk: (chunk: StreamChunk) => void
): Promise<ParsedStreamResult> {
  let fullText = '';
  let fullThinking = '';

  await consumeLines(body, (line) => {
    if (!line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    try {
      const obj = JSON.parse(payload) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string; thought?: boolean }>;
          };
        }>;
      };
      const parts = obj.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        const piece = part.text ?? '';
        if (!piece) continue;
        if (part.thought) {
          fullThinking += piece;
          onChunk({ delta: '', done: false, thinkingDelta: piece });
        } else {
          fullText += piece;
          onChunk({ delta: piece, done: false });
        }
      }
    } catch {
      // Ignore malformed/keepalive SSE frames
    }
  });

  onChunk({ delta: '', done: true });
  return { text: fullText, thinking: fullThinking };
}
