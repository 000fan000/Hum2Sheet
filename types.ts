
export interface DetectedNote {
  midi: number;
  name: string;
  frequency: number;
  startTime: number;
  duration: number;
}

export interface TranscriptionResult {
  abc: string;
  title: string;
  key: string;
  timeSignature: string;
}

export type LLMProvider = 'gemini' | 'openai';

export interface AppSettings {
  provider: LLMProvider;
  openaiEndpoint: string;
  openaiModel: string;
  openaiKey: string;
}
