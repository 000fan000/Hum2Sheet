
import { GoogleGenAI, Type } from "@google/genai";
import { DetectedNote, TranscriptionResult, AppSettings } from "../types";

const getSystemPrompt = () => `
    I have a sequence of notes detected from a person humming. 
    The raw data contains MIDI notes and durations in milliseconds.
    Please analyze this sequence and convert it into a clean musical piece in ABC notation.
    
    Tasks:
    1. Quantize the notes to standard musical durations (quarter notes, half notes, etc.).
    2. Infer the most likely Key Signature (e.g., C major, G major).
    3. Infer the most likely Time Signature (e.g., 4/4, 3/4).
    4. Group notes into logical bars.
    5. Clean up any "jitter" or accidental notes that look like transcription errors.
    
    Return the result in JSON format with the following keys:
    - abc: The complete ABC notation string.
    - title: A creative title.
    - key: The inferred key signature.
    - timeSignature: The inferred time signature.
`;

export async function transcribeMelody(notes: DetectedNote[], settings: AppSettings): Promise<TranscriptionResult> {
  const noteData = notes.map(n => ({
    midi: n.midi,
    name: n.name,
    durationMs: Math.round(n.duration * 1000)
  }));

  const userPrompt = `Raw Data: ${JSON.stringify(noteData)}`;

  if (settings.provider === 'gemini') {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-preview",
      contents: userPrompt,
      config: {
        systemInstruction: getSystemPrompt(),
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            abc: { type: Type.STRING },
            title: { type: Type.STRING },
            key: { type: Type.STRING },
            timeSignature: { type: Type.STRING }
          },
          required: ["abc", "title", "key", "timeSignature"]
        }
      }
    });

    try {
      return JSON.parse(response.text) as TranscriptionResult;
    } catch (e) {
      throw new Error("Failed to parse Gemini response");
    }
  } else {
    // OpenAI Compatible Path
    const endpoint = settings.openaiEndpoint.replace(/\/$/, '') + '/chat/completions';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${settings.openaiKey}`
      },
      body: JSON.stringify({
        model: settings.openaiModel,
        messages: [
          { role: 'system', content: getSystemPrompt() + " IMPORTANT: Return ONLY valid JSON." },
          { role: 'user', content: userPrompt }
        ],
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error?.message || `HTTP Error ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices[0].message.content;
    try {
      return JSON.parse(content) as TranscriptionResult;
    } catch (e) {
      throw new Error("Failed to parse Custom AI response");
    }
  }
}
