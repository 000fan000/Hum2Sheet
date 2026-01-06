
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
        scale: 0.9,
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
    if (!synthControlRef.current || isPlaying) return;
    try {
      setIsPlaying(true);
      await synthControlRef.current.synthInstance.prime();
      synthControlRef.current.synthInstance.start();
    } catch (e) {
      console.error("Playback error:", e);
      setIsPlaying(false);
    }
  };

  const stopPlayback = () => {
    try {
      if (synthControlRef.current?.synthInstance) {
        synthControlRef.current.synthInstance.stop();
      }
    } catch (e) {
      console.error("Error stopping playback:", e);
    } finally {
      setIsPlaying(false);
    }
  };

  if (!abc) return null;

  return (
    <div className="flex flex-col gap-6 w-full max-w-full overflow-hidden">
      <div className="w-full overflow-x-auto pb-4 custom-scrollbar">
        <div ref={containerRef} className="staff-container w-full min-w-[300px]" />
      </div>

      <div className="flex flex-col gap-3">
        {!isPlaying ? (
          <button
            onClick={startPlayback}
            disabled={!isSynthReady}
            type="button"
            className={`w-full flex items-center justify-center gap-3 py-4 rounded-xl font-black uppercase tracking-widest text-sm shadow-xl transition-all active:scale-95 ${
              isSynthReady 
              ? 'bg-green-500 hover:bg-green-600 text-white shadow-green-100' 
              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
          >
            {isSynthReady ? <Play size={20} fill="currentColor" /> : <Loader2 size={20} className="animate-spin" />}
            {isSynthReady ? 'Play Score' : 'Preparing Audio...'}
          </button>
        ) : (
          <button
            onClick={stopPlayback}
            type="button"
            className="w-full flex items-center justify-center gap-3 py-4 bg-red-500 hover:bg-red-600 text-white rounded-xl font-black uppercase tracking-widest text-sm shadow-xl shadow-red-100 transition-all active:scale-95"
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
