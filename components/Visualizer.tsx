
import React, { useEffect, useRef } from 'react';

interface VisualizerProps {
  analyser: AnalyserNode | null;
  currentPitch: number;
}

const Visualizer: React.FC<VisualizerProps> = ({ analyser, currentPitch }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!analyser || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    let animationId: number;

    const draw = () => {
      animationId = requestAnimationFrame(draw);
      analyser.getByteTimeDomainData(dataArray);

      // Match parent bg exactly
      ctx.fillStyle = '#fef2f2'; // Soft red bg during recording
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ef4444'; // Red line for recording
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();

      const sliceWidth = canvas.width * 1.0 / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = v * canvas.height / 2;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }

        x += sliceWidth;
      }

      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();

      // Pitch indicator overlay
      if (currentPitch > 0) {
        ctx.fillStyle = '#b91c1c';
        ctx.font = 'bold 12px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(currentPitch)} Hz`, canvas.width / 2, 20);
      }
    };

    draw();

    return () => cancelAnimationFrame(animationId);
  }, [analyser, currentPitch]);

  return (
    <div className="relative w-full h-24 bg-red-50 border border-red-100 rounded-2xl overflow-hidden">
      <canvas ref={canvasRef} width={600} height={120} className="w-full h-full opacity-60" />
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
         <div className="w-1 h-12 bg-red-500/20 rounded-full"></div>
      </div>
    </div>
  );
};

export default Visualizer;
