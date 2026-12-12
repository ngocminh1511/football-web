import "server-only";

export class AiError extends Error {}

export interface ModelOption {
  id: string;
  label: string;
}

export interface ModelCall {
  model: string;
  system: string;
  prompt: string;
}

export interface ModelReply {
  text: string;
  /** Đã parse sẵn theo schema (Claude structured outputs), null thì tự parse từ text. */
  parsed: unknown;
  model: string;
}
