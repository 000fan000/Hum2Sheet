
import { GoogleGenAI, Type } from "@google/genai";
import { DetectedNote, TranscriptionResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export async function transcribeMelody(notes: DetectedNote[]): Promise<TranscriptionResult> {
  const noteData = notes.map(n => ({
    midi: n.midi,
    name: n.name,
    durationMs: Math.round(n.duration * 1000)
  }));

  const prompt = `
    I have a sequence of notes detected from a person humming. 
    The raw data contains MIDI notes and durations in milliseconds.
    Please analyze this sequence and convert it into a clean musical piece in ABC notation.
    
    Tasks:
    1. Quantize the notes to standard musical durations (quarter notes, half notes, etc.).
    2. Infer the most likely Key Signature (e.g., C major, G major).
    3. Infer the most likely Time Signature (e.g., 4/4, 3/4).
    4. Group notes into logical bars.
    5. Clean up any "jitter" or accidental notes that look like transcription errors.
    
    Raw Data: ${JSON.stringify(noteData)}
    
    Return the result in JSON format.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-pro-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          abc: {
            type: Type.STRING,
            description: "The complete ABC notation string including X, T, M, L, K headers."
          },
          title: {
            type: Type.STRING,
            description: "A creative title for the melody."
          },
          key: {
            type: Type.STRING,
            description: "The inferred key."
          },
          timeSignature: {
            type: Type.STRING,
            description: "The inferred time signature."
          }
        },
        required: ["abc", "title", "key", "timeSignature"]
      }
    }
  });

  try {
    const result = JSON.parse(response.text);
    return result as TranscriptionResult;
  } catch (e) {
    console.error("Failed to parse Gemini response", e);
    throw new Error("Could not process the melody.");
  }
}
