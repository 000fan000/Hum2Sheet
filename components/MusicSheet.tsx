
import React, { useEffect, useRef, useState } from 'react';
import { Play, Square, Loader2 } from 'lucide-react';

interface MusicSheetProps {
  abc: string;
}

const MusicSheet: React.FC<MusicSheetProps> = ({ abc }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const synthControlRef = useRef<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSynthReady, setIsSynthReady] = useState(false);

  useEffect(() => {
    if (containerRef.current && abc && (window as any).abcjs) {
      const visualObj = (window as any).abcjs.renderAbc(containerRef.current, abc, {
        responsive: 'resize',
        paddingtop: 0,
        paddingbottom: 0,
        paddingright: 0,
        paddingleft: 0,
        scale: 1.2,
      })[0];

      if ((window as any).abcjs.synth.supportsAudio()) {
        const synthControl = new (window as any).abcjs.synth.SynthController();
        const synthInstance = new (window as any).abcjs.synth.CreateSynth();

        synthInstance.init({
          visualObj: visualObj,
          options: {
            program: 0, // Piano
          }
        }).then(() => {
          synthControlRef.current = { synthControl, synthInstance };
          setIsSynthReady(true);
        }).catch(err => {
          console.warn("Synth initialization failed", err);
        });
      }
    }

    return () => {
      stopPlayback();
    };
  }, [abc]);

  const startPlayback = async () => {
    if (!synthControlRef.current) return;
    try {
      setIsPlaying(true);
      await synthControlRef.current.synthInstance.prime();
      synthControlRef.current.synthInstance.start();
      
      // Monitor status (this is simplified as ABCjs start doesn't return a completion promise directly)
      // In a real app we'd use events, but here we'll let users manually stop.
    } catch (e) {
      console.error(e);
      setIsPlaying(false);
    }
  };

  const stopPlayback = () => {
    if (synthControlRef.current?.synthInstance) {
      synthControlRef.current.synthInstance.stop();
    }
    setIsPlaying(false);
  };

  if (!abc) return null;

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="p-6 bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden relative group">
        <div ref={containerRef} className="staff-container w-full" />
      </div>

      <div className="flex justify-center gap-3">
        {!isPlaying ? (
          <button
            onClick={startPlayback}
            disabled={!isSynthReady}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-full font-bold shadow-md transition-all active:scale-95 ${
              isSynthReady 
              ? 'bg-green-600 hover:bg-green-700 text-white' 
              : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            }`}
          >
            {isSynthReady ? <Play size={20} fill="currentColor" /> : <Loader2 size={20} className="animate-spin" />}
            {isSynthReady ? 'Play Melody' : 'Preparing Audio...'}
          </button>
        ) : (
          <button
            onClick={stopPlayback}
            className="flex items-center gap-2 px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full font-bold shadow-md transition-all active:scale-95"
          >
            <Square size={20} fill="currentColor" />
            Stop Playback
          </button>
        )}
      </div>
    </div>
  );
};

export default MusicSheet;
