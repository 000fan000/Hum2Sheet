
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
