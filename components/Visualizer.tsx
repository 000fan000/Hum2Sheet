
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

      ctx.fillStyle = 'rgb(249, 250, 251)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.lineWidth = 2;
      ctx.strokeStyle = '#3b82f6';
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
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 16px Inter';
        ctx.fillText(`${Math.round(currentPitch)} Hz`, 20, 30);
      }
    };

    draw();

    return () => cancelAnimationFrame(animationId);
  }, [analyser, currentPitch]);

  return (
    <div className="relative w-full h-40 bg-gray-50 border border-gray-200 rounded-lg overflow-hidden shadow-inner">
      <canvas ref={canvasRef} width={800} height={160} className="w-full h-full" />
    </div>
  );
};

export default Visualizer;
