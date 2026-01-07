
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Square, Mic, RefreshCcw, Music, Info, Save, ChevronRight, Loader2, X, Settings as SettingsIcon } from 'lucide-react';
import Visualizer from './components/Visualizer';
import MusicSheet from './components/MusicSheet';
import { transcribeMelody } from './services/geminiService';
import { DetectedNote, TranscriptionResult, AppSettings } from './types';
import { autoCorrelate, freqToMidi, midiToName } from './utils/audioUtils';

const DEFAULT_SETTINGS: AppSettings = {
  provider: 'gemini',
  openaiEndpoint: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o',
  openaiKey: ''
};

const App: React.FC = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [currentPitch, setCurrentPitch] = useState(-1);
  const [detectedNotes, setDetectedNotes] = useState<DetectedNote[]>([]);
  const [transcription, setTranscription] = useState<TranscriptionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Settings State
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('hum2sheet_settings');
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordingNotesRef = useRef<DetectedNote[]>([]);
  const lastPitchRef = useRef<number>(-1);
  const noteStartTimeRef = useRef<number>(0);

  const detectionFrameRef = useRef<number>();

  useEffect(() => {
    localStorage.setItem('hum2sheet_settings', JSON.stringify(settings));
  }, [settings]);

  const startPitchDetection = useCallback(() => {
    if (!analyserRef.current || !audioContextRef.current) return;

    const buffer = new Float32Array(2048);
    
    const detect = () => {
      if (!analyserRef.current || !audioContextRef.current) return;
      
      analyserRef.current.getFloatTimeDomainData(buffer);
      const pitch = autoCorrelate(buffer, audioContextRef.current.sampleRate);
      
      const now = performance.now() / 1000;

      if (pitch !== -1 && pitch > 50 && pitch < 1500) { 
        const midi = freqToMidi(pitch);
        setCurrentPitch(pitch);

        if (Math.abs(midi - lastPitchRef.current) > 0.8) {
          if (lastPitchRef.current !== -1) {
            const duration = now - noteStartTimeRef.current;
            if (duration > 0.08) {
              recordingNotesRef.current.push({
                midi: Math.round(lastPitchRef.current),
                name: midiToName(Math.round(lastPitchRef.current)),
                frequency: pitch,
                startTime: noteStartTimeRef.current,
                duration: duration
              });
            }
          }
          lastPitchRef.current = midi;
          noteStartTimeRef.current = now;
        }
      } else {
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
    try {
      if (detectionFrameRef.current) cancelAnimationFrame(detectionFrameRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(console.error);
      }
    } catch (e) {
      console.error("Cleanup error during stop:", e);
    }

    setIsRecording(false);
    const finalNotes = [...recordingNotesRef.current];
    setDetectedNotes(finalNotes);
    
    if (finalNotes.length > 2) {
      handleTranscription(finalNotes);
    } else {
      setError("No melody detected. Try humming clearly for a few seconds.");
    }
  };

  const cancelRecording = () => {
    if (detectionFrameRef.current) cancelAnimationFrame(detectionFrameRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(console.error);
    }
    
    setIsRecording(false);
    setDetectedNotes([]);
    setCurrentPitch(-1);
    setError(null);
  };

  const handleTranscription = async (notes: DetectedNote[]) => {
    setIsTranscribing(true);
    try {
      const result = await transcribeMelody(notes, settings);
      setTranscription(result);
    } catch (err: any) {
      setError(err.message || "AI failed to transcribe your melody. Let's try again.");
    } finally {
      setIsTranscribing(false);
    }
  };

  const reset = () => {
    setTranscription(null);
    setDetectedNotes([]);
    setError(null);
    setCurrentPitch(-1);
    setIsRecording(false);
  };

  return (
    <div className="min-h-screen bg-white sm:bg-gray-50 flex flex-col items-center selection:bg-blue-100 relative">
      
      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl animate-in slide-in-from-bottom-10 duration-300">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-900">AI Configuration</h2>
              <button onClick={() => setShowSettings(false)} className="p-2 bg-gray-100 rounded-full text-gray-500 hover:text-gray-900 transition-colors">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6">
              <div className="flex bg-gray-100 p-1 rounded-xl">
                <button 
                  onClick={() => setSettings(s => ({ ...s, provider: 'gemini' }))}
                  className={`flex-1 py-2 px-4 rounded-lg font-bold text-sm transition-all ${settings.provider === 'gemini' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  Gemini (Default)
                </button>
                <button 
                  onClick={() => setSettings(s => ({ ...s, provider: 'openai' }))}
                  className={`flex-1 py-2 px-4 rounded-lg font-bold text-sm transition-all ${settings.provider === 'openai' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  Custom OpenAI
                </button>
              </div>

              {settings.provider === 'openai' && (
                <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                  <div className="space-y-1">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Base URL</label>
                    <input 
                      type="text" 
                      value={settings.openaiEndpoint}
                      onChange={e => setSettings(s => ({ ...s, openaiEndpoint: e.target.value }))}
                      placeholder="https://api.openai.com/v1"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Model ID</label>
                    <input 
                      type="text" 
                      value={settings.openaiModel}
                      onChange={e => setSettings(s => ({ ...s, openaiModel: e.target.value }))}
                      placeholder="gpt-4o"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest">API Key</label>
                    <input 
                      type="password" 
                      value={settings.openaiKey}
                      onChange={e => setSettings(s => ({ ...s, openaiKey: e.target.value }))}
                      placeholder="sk-..."
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                  </div>
                </div>
              )}

              {settings.provider === 'gemini' && (
                <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100 flex gap-3 animate-in fade-in duration-300">
                  <Info size={20} className="text-blue-500 shrink-0 mt-1" />
                  <p className="text-sm text-blue-700 leading-snug">
                    Standard mode uses Google Gemini Pro 3 for transcription. No setup required.
                  </p>
                </div>
              )}

              <button 
                onClick={() => setShowSettings(false)}
                className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all active:scale-95 shadow-lg shadow-blue-100"
              >
                Save Configuration
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="w-full bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="bg-blue-600 p-1.5 rounded-lg text-white">
            <Music size={20} />
          </div>
          <h1 className="text-lg font-bold text-gray-900 tracking-tight">Hum2Sheet</h1>
        </div>
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setShowSettings(true)}
            className="p-2 text-gray-400 hover:text-blue-600 active:bg-blue-50 rounded-full transition-all"
            aria-label="Settings"
          >
            <SettingsIcon size={18} />
          </button>
          <button 
            onClick={reset}
            className="p-2 text-gray-400 hover:text-blue-600 active:bg-blue-50 rounded-full transition-all"
            aria-label="Reset"
          >
            <RefreshCcw size={18} />
          </button>
        </div>
      </header>

      <main className="w-full max-w-lg flex-1 flex flex-col px-4 py-6 sm:py-10 gap-6">
        
        {/* State Container */}
        <section className="flex-1 flex flex-col justify-center">
          
          {!transcription && !isTranscribing && (
            <div className="space-y-8 animate-in fade-in duration-500">
              <div className="text-center space-y-2">
                <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 leading-tight">
                  {isRecording ? "Recording..." : "Hum your melody"}
                </h2>
                <p className="text-gray-500 text-base">
                  {isRecording 
                    ? "Keep humming clearly!" 
                    : "Tap the mic and sing a tune."}
                </p>
              </div>

              <div className="flex flex-col items-center justify-center py-6">
                <div className={`relative p-12 sm:p-14 rounded-full transition-all duration-500 ${isRecording ? 'bg-red-50 scale-105' : 'bg-blue-50'}`}>
                  {isRecording ? (
                    <button 
                      onClick={stopRecording}
                      type="button"
                      className="bg-red-500 hover:bg-red-600 text-white w-24 h-24 sm:w-28 sm:h-28 rounded-full shadow-2xl shadow-red-200 flex flex-col items-center justify-center gap-1 transition-all active:scale-90 animate-pulse z-20 relative"
                    >
                      <Square size={32} fill="currentColor" />
                      <span className="text-[10px] font-black tracking-tighter uppercase">STOP</span>
                    </button>
                  ) : (
                    <button 
                      onClick={startRecording}
                      type="button"
                      className="bg-blue-600 hover:bg-blue-700 text-white w-24 h-24 sm:w-28 sm:h-28 rounded-full shadow-2xl shadow-blue-200 flex items-center justify-center transition-all active:scale-90 z-20 relative"
                    >
                      <Mic size={40} />
                    </button>
                  )}
                  {isRecording && (
                    <div className="absolute inset-0 rounded-full border-4 border-red-200 animate-ping opacity-40 pointer-events-none z-10" />
                  )}
                </div>
                
                {isRecording && (
                   <button 
                    onClick={cancelRecording}
                    className="mt-8 px-4 py-2 flex items-center gap-2 text-gray-400 hover:text-red-500 text-sm font-semibold transition-colors z-20"
                  >
                    <X size={16} /> Cancel
                  </button>
                )}
              </div>

              {isRecording && (
                <div className="w-full px-2">
                  <Visualizer analyser={analyserRef.current} currentPitch={currentPitch} />
                </div>
              )}
            </div>
          )}

          {isTranscribing && (
            <div className="py-20 space-y-6 text-center animate-in zoom-in-95 duration-300">
              <div className="relative flex justify-center">
                <div className="absolute inset-0 bg-blue-100 rounded-full scale-150 blur-3xl opacity-20"></div>
                <Loader2 size={64} className="text-blue-600 animate-spin relative z-10" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-gray-900">Transcribing...</h2>
                <p className="text-gray-500 max-w-xs mx-auto text-sm">
                  Using <span className="text-blue-600 font-bold">{settings.provider === 'gemini' ? 'Gemini Pro' : settings.openaiModel}</span> to write your score.
                </p>
              </div>
            </div>
          )}

          {transcription && (
            <div className="animate-in fade-in slide-in-from-bottom-6 duration-700 flex flex-col h-full gap-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <h2 className="text-2xl font-extrabold text-gray-900 leading-none">{transcription.title}</h2>
                    <div className="flex gap-3 text-xs font-bold text-gray-400 uppercase tracking-widest">
                      <span className="flex items-center gap-1 bg-gray-100 px-2 py-0.5 rounded">
                        Key: {transcription.key}
                      </span>
                      <span className="flex items-center gap-1 bg-gray-100 px-2 py-0.5 rounded">
                        {transcription.timeSignature}
                      </span>
                    </div>
                  </div>
                  <button 
                    onClick={reset}
                    className="p-2 text-gray-400 hover:text-blue-600 bg-gray-50 rounded-lg transition-colors"
                  >
                    <RefreshCcw size={18} />
                  </button>
                </div>

                <div className="bg-white sm:bg-gray-50 rounded-2xl p-4 sm:p-6 min-h-[300px] flex items-center justify-center border border-gray-100 sm:border-dashed sm:border-gray-200 overflow-x-auto">
                  <MusicSheet abc={transcription.abc} />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button 
                    onClick={reset}
                    className="w-full py-4 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition-all font-bold text-sm active:scale-95"
                  >
                    Try Again
                  </button>
                  <button className="w-full py-4 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-100 transition-all font-bold text-sm flex items-center justify-center gap-2 active:scale-95">
                    <Save size={18} /> Save
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {error && (
          <div className="bg-red-50 border border-red-100 text-red-700 px-4 py-4 rounded-xl flex items-start gap-3 animate-in slide-in-from-top-2">
            <Info size={20} className="mt-0.5 shrink-0" />
            <p className="text-sm font-semibold">{error}</p>
          </div>
        )}

        {/* Info/Tips Section */}
        {!isRecording && !isTranscribing && !transcription && (
          <div className="space-y-4 pt-4 border-t border-gray-100">
            <h3 className="text-xs font-black text-gray-300 uppercase tracking-[0.2em] mb-2">Tips for success</h3>
            <div className="grid grid-cols-1 gap-3">
              <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl border border-gray-100">
                <div className="bg-blue-100 p-2.5 rounded-lg text-blue-600">
                  <Mic size={18} />
                </div>
                <div>
                  <h4 className="font-bold text-gray-900 text-sm">"La la la"</h4>
                  <p className="text-xs text-gray-500">Hum clear, distinct syllables.</p>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl border border-gray-100">
                <div className="bg-green-100 p-2.5 rounded-lg text-green-600">
                  <Info size={18} />
                </div>
                <div>
                  <h4 className="font-bold text-gray-900 text-sm">Quiet Room</h4>
                  <p className="text-xs text-gray-500">Avoid background noise.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="w-full py-6 text-center">
        <p className="text-[10px] font-bold text-gray-300 uppercase tracking-widest leading-none">
          Powered by Gemini & Custom AI
        </p>
      </footer>
    </div>
  );
};

export default App;
