
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Square, Mic, RefreshCcw, Music, Info, Save, ChevronRight, Loader2, X } from 'lucide-react';
import Visualizer from './components/Visualizer';
import MusicSheet from './components/MusicSheet';
import { transcribeMelody } from './services/geminiService';
import { DetectedNote, TranscriptionResult } from './types';
import { autoCorrelate, freqToMidi, midiToName } from './utils/audioUtils';

const App: React.FC = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [currentPitch, setCurrentPitch] = useState(-1);
  const [detectedNotes, setDetectedNotes] = useState<DetectedNote[]>([]);
  const [transcription, setTranscription] = useState<TranscriptionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordingNotesRef = useRef<DetectedNote[]>([]);
  const lastPitchRef = useRef<number>(-1);
  const lastTimeRef = useRef<number>(0);
  const noteStartTimeRef = useRef<number>(0);

  // Animation frame for pitch detection
  const detectionFrameRef = useRef<number>();

  const startPitchDetection = useCallback(() => {
    if (!analyserRef.current || !audioContextRef.current) return;

    const buffer = new Float32Array(2048);
    
    const detect = () => {
      analyserRef.current!.getFloatTimeDomainData(buffer);
      const pitch = autoCorrelate(buffer, audioContextRef.current!.sampleRate);
      
      const now = performance.now() / 1000;

      if (pitch !== -1 && pitch > 50 && pitch < 1500) { // Valid range for humming
        const midi = freqToMidi(pitch);
        setCurrentPitch(pitch);

        // Logic to detect "new" notes vs continuing same note
        if (Math.abs(midi - lastPitchRef.current) > 0.8) {
          // If we had a previous note, save it
          if (lastPitchRef.current !== -1) {
            const duration = now - noteStartTimeRef.current;
            if (duration > 0.08) { // Minimum note duration (80ms)
              recordingNotesRef.current.push({
                midi: Math.round(lastPitchRef.current),
                name: midiToName(Math.round(lastPitchRef.current)),
                frequency: pitch,
                startTime: noteStartTimeRef.current,
                duration: duration
              });
            }
          }
          // Start new note
          lastPitchRef.current = midi;
          noteStartTimeRef.current = now;
        }
      } else {
        // Silence detected
        if (lastPitchRef.current !== -1) {
          const duration = now - noteStartTimeRef.current;
          if (duration > 0.08) {
            recordingNotesRef.current.push({
              midi: Math.round(lastPitchRef.current),
              name: midiToName(Math.round(lastPitchRef.current)),
              frequency: 0,
              startTime: noteStartTimeRef.current,
              duration: duration
            });
          }
          lastPitchRef.current = -1;
        }
        setCurrentPitch(-1);
      }

      detectionFrameRef.current = requestAnimationFrame(detect);
    };

    detect();
  }, []);

  const startRecording = async () => {
    try {
      setError(null);
      setTranscription(null);
      setDetectedNotes([]);
      recordingNotesRef.current = [];
      lastPitchRef.current = -1;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      audioContextRef.current = new AudioContext();
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 2048;

      sourceRef.current = audioContextRef.current.createMediaStreamSource(stream);
      sourceRef.current.connect(analyserRef.current);

      setIsRecording(true);
      noteStartTimeRef.current = performance.now() / 1000;
      startPitchDetection();
    } catch (err: any) {
      console.error(err);
      setError("Please allow microphone access to use this app.");
    }
  };

  const stopRecording = () => {
    if (detectionFrameRef.current) cancelAnimationFrame(detectionFrameRef.current);
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }

    setIsRecording(false);
    setDetectedNotes([...recordingNotesRef.current]);
    
    if (recordingNotesRef.current.length > 2) {
      handleTranscription(recordingNotesRef.current);
    } else {
      setError("No melody detected. Try humming clearly for a few seconds.");
    }
  };

  const cancelRecording = () => {
    if (detectionFrameRef.current) cancelAnimationFrame(detectionFrameRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
    if (audioContextRef.current) audioContextRef.current.close();
    
    setIsRecording(false);
    setDetectedNotes([]);
    setCurrentPitch(-1);
    setError(null);
  };

  const handleTranscription = async (notes: DetectedNote[]) => {
    setIsTranscribing(true);
    try {
      const result = await transcribeMelody(notes);
      setTranscription(result);
    } catch (err: any) {
      setError("AI failed to transcribe your melody. Let's try again.");
    } finally {
      setIsTranscribing(false);
    }
  };

  const reset = () => {
    setTranscription(null);
    setDetectedNotes([]);
    setError(null);
    setCurrentPitch(-1);
  };

  return (
    <div className="min-h-screen flex flex-col items-center py-8 px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="w-full max-w-4xl flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="bg-blue-600 p-2 rounded-lg text-white shadow-lg">
            <Music size={28} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Hum2Sheet</h1>
            <p className="text-sm text-gray-500 font-medium">Melody to Music Sheet</p>
          </div>
        </div>
        <button 
          onClick={reset}
          className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-all"
        >
          <RefreshCcw size={20} />
        </button>
      </header>

      <main className="w-full max-w-4xl space-y-6">
        {/* Main Control Card */}
        <section className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 text-center relative overflow-hidden">
          {!transcription && !isTranscribing && (
            <div className="space-y-6">
              <div className="flex flex-col items-center justify-center mb-4">
                <div className={`relative p-8 rounded-full transition-all duration-300 ${isRecording ? 'bg-red-50 scale-105' : 'bg-blue-50'}`}>
                  {isRecording ? (
                    <div className="flex flex-col items-center gap-4">
                       <button 
                        onClick={stopRecording}
                        className="bg-red-500 hover:bg-red-600 text-white p-6 rounded-full shadow-xl transition-all active:scale-95 animate-pulse z-10"
                      >
                        <Square size={32} fill="currentColor" />
                      </button>
                      <span className="text-red-600 font-bold tracking-widest text-xs uppercase animate-pulse">
                        STOP
                      </span>
                    </div>
                  ) : (
                    <button 
                      onClick={startRecording}
                      className="bg-blue-600 hover:bg-blue-700 text-white p-6 rounded-full shadow-xl transition-all active:scale-95"
                    >
                      <Mic size={32} />
                    </button>
                  )}
                  {isRecording && (
                    <div className="absolute inset-0 rounded-full border-2 border-red-200 animate-ping opacity-75" />
                  )}
                </div>
                
                {isRecording && (
                   <button 
                    onClick={cancelRecording}
                    className="mt-4 flex items-center gap-1 text-gray-400 hover:text-gray-600 text-sm font-medium transition-colors"
                  >
                    <X size={14} /> Cancel Recording
                  </button>
                )}
              </div>

              <div>
                <h2 className="text-xl font-semibold text-gray-800">
                  {isRecording ? "Recording your melody..." : "Ready to hum?"}
                </h2>
                <p className="text-gray-500 mt-2">
                  {isRecording 
                    ? "Keep humming until you're finished, then hit the STOP button!" 
                    : "Click the mic and hum a simple tune to see the magic happen."}
                </p>
              </div>

              {isRecording && (
                <div className="max-w-md mx-auto">
                  <Visualizer analyser={analyserRef.current} currentPitch={currentPitch} />
                </div>
              )}
            </div>
          )}

          {isTranscribing && (
            <div className="py-12 space-y-4">
              <div className="flex justify-center">
                <Loader2 size={48} className="text-blue-600 animate-spin" />
              </div>
              <h2 className="text-xl font-semibold text-gray-800">Transcribing Melody...</h2>
              <p className="text-gray-500 max-w-sm mx-auto">
                Our AI is analyzing your pitch, inferring the key signature, and drafting your musical score.
              </p>
            </div>
          )}

          {transcription && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex items-center justify-between mb-6">
                <div className="text-left">
                  <h2 className="text-2xl font-bold text-gray-900">{transcription.title}</h2>
                  <div className="flex gap-4 mt-1 text-sm text-gray-500">
                    <span className="flex items-center gap-1">
                      <Music size={14} /> Key: {transcription.key}
                    </span>
                    <span className="flex items-center gap-1">
                      <ChevronRight size={14} /> Time: {transcription.timeSignature}
                    </span>
                  </div>
                </div>
                <div className="flex gap-2">
                   <button 
                    onClick={reset}
                    className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors font-medium text-sm"
                  >
                    <RefreshCcw size={16} /> New Recording
                  </button>
                  <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-md transition-all font-medium text-sm">
                    <Save size={16} /> Save
                  </button>
                </div>
              </div>
              
              <div className="bg-gray-50 rounded-xl p-6 min-h-[300px] flex items-center justify-center border border-dashed border-gray-200">
                <MusicSheet abc={transcription.abc} />
              </div>
            </div>
          )}
        </section>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-3 animate-shake">
            <Info size={18} />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Tips Section */}
        {!isRecording && !isTranscribing && !transcription && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
            <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
              <div className="bg-blue-50 w-10 h-10 flex items-center justify-center rounded-lg text-blue-600 mb-4">
                <Mic size={20} />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">Clear Humming</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Try humming "la la la" or "doo doo doo" for better pitch separation and recognition.
              </p>
            </div>
            <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
              <div className="bg-green-50 w-10 h-10 flex items-center justify-center rounded-lg text-green-600 mb-4">
                <Info size={20} />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">Quiet Setting</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Record in a quiet environment to prevent background noise from affecting the transcription.
              </p>
            </div>
            <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
              <div className="bg-purple-50 w-10 h-10 flex items-center justify-center rounded-lg text-purple-600 mb-4">
                <Play size={20} />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">Short Melodies</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Aim for 5-15 seconds of melody for the most accurate and musical results.
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-auto pt-12 pb-6 text-gray-400 text-sm">
        <p>© 2024 Hum2Sheet. Powered by Gemini AI.</p>
      </footer>
    </div>
  );
};

export default App;
