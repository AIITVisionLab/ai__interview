"use client";

import { useEffect, useMemo, useRef } from "react";

interface Live2DAvatarProps {
  modelUrl?: string;
  audioElement?: HTMLAudioElement | null;
  isSpeaking?: boolean;
}

export default function Live2DAvatar({ 
  modelUrl = "https://cdn.jsdelivr.net/gh/guansss/pixi-live2d-display/test/assets/haru/haru_greeter_t03.model3.json",
  audioElement = null,
  isSpeaking = false
}: Live2DAvatarProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // HTML content for the iframe to isolate PixiJS and WebGL completely from Next.js React strict mode
  const iframeContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { margin: 0; overflow: hidden; background-color: transparent; }
        canvas { display: block; width: 100vw; height: 100vh; }
      </style>
      <script src="https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js"></script>
      <script src="https://cdn.jsdelivr.net/gh/dylanNew/live2d/webgl/Live2D/lib/live2d.min.js"></script>
      <script src="https://cdn.jsdelivr.net/npm/pixi.js@6.5.10/dist/browser/pixi.min.js"></script>
      <script src="https://cdn.jsdelivr.net/npm/pixi-live2d-display@0.4.0/dist/index.min.js"></script>
    </head>
    <body>
      <canvas id="canvas"></canvas>
      <script>
        // We use Pixi v6 in the iframe to completely avoid the v7 checkMaxIfStatementsInShader bug
        const app = new PIXI.Application({
          view: document.getElementById('canvas'),
          autoStart: true,
          backgroundAlpha: 0,
          resizeTo: window,
          resolution: window.devicePixelRatio || 1,
        });

        let currentModel = null;

        PIXI.live2d.Live2DModel.from('${modelUrl}').then((model) => {
          currentModel = model;
          app.stage.addChild(model);
          
          model.anchor.set(0.5, 0.5);
          
          const resize = () => {
            const scaleX = (window.innerWidth * 0.8) / model.width;
            const scaleY = (window.innerHeight * 0.8) / model.height;
            const scale = Math.min(scaleX, scaleY);
            model.scale.set(scale);
            model.x = window.innerWidth / 2;
            model.y = window.innerHeight / 2 + (model.height * scale * 0.1);
          };
          
          resize();
          window.addEventListener('resize', resize);
        }).catch(console.error);

        // Listen for lip-sync messages from parent window
        window.addEventListener('message', (event) => {
          if (event.data && event.data.type === 'lipSync' && currentModel) {
            const value = event.data.value;
            if (currentModel.internalModel && currentModel.internalModel.coreModel) {
              currentModel.internalModel.coreModel.setParameterValueById('ParamMouthOpenY', value);
            }
          }
        });
      </script>
    </body>
    </html>
  `;

  const iframeSrc = useMemo(() => {
    const blob = new Blob([iframeContent], { type: "text/html" });
    return URL.createObjectURL(blob);
  }, [iframeContent]);

  useEffect(() => {
    return () => URL.revokeObjectURL(iframeSrc);
  }, [iframeSrc]);

  // Setup Web Audio API for Lip-Sync
  useEffect(() => {
    if (!audioElement) return;

    try {
      if (!audioContextRef.current) {
        const webkitAudioContext = (
          window as unknown as { webkitAudioContext?: typeof AudioContext }
        ).webkitAudioContext;
        const AudioContextCtor = window.AudioContext ?? webkitAudioContext;
        if (!AudioContextCtor) return;
        audioContextRef.current = new AudioContextCtor();
      }
      
      const audioCtx = audioContextRef.current;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      if (!analyserRef.current) {
        analyserRef.current = audioCtx.createAnalyser();
        analyserRef.current.fftSize = 256;
      }

      if (!sourceRef.current) {
        sourceRef.current = audioCtx.createMediaElementSource(audioElement);
        sourceRef.current.connect(analyserRef.current);
        analyserRef.current.connect(audioCtx.destination);
      }
    } catch (err) {
      console.warn("Web Audio API setup failed or already connected:", err);
    }
  }, [audioElement]);

  // Handle Lip-Sync loop
  useEffect(() => {
    const loop = () => {
      let mouthValue = 0;

      if (isSpeaking && analyserRef.current) {
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteTimeDomainData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const amplitude = (dataArray[i] - 128) / 128.0;
          sum += amplitude * amplitude;
        }
        const rms = Math.sqrt(sum / dataArray.length);
        mouthValue = Math.min(rms * 5.0, 1.0);
      }

      // Send message to iframe
      if (iframeRef.current && iframeRef.current.contentWindow) {
        iframeRef.current.contentWindow.postMessage({ type: 'lipSync', value: mouthValue }, '*');
      }

      if (isSpeaking) {
        animationFrameRef.current = requestAnimationFrame(loop);
      } else if (mouthValue > 0) {
        // Ensure mouth closes when stopped
        if (iframeRef.current && iframeRef.current.contentWindow) {
          iframeRef.current.contentWindow.postMessage({ type: 'lipSync', value: 0 }, '*');
        }
      }
    };

    if (isSpeaking) {
      loop();
    } else {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (iframeRef.current && iframeRef.current.contentWindow) {
        iframeRef.current.contentWindow.postMessage({ type: 'lipSync', value: 0 }, '*');
      }
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isSpeaking]);

  return (
    <div className="w-full h-full relative z-10 rounded-2xl overflow-hidden bg-zinc-900/50">
      {iframeSrc && (
        <iframe 
          ref={iframeRef}
          src={iframeSrc} 
          className="w-full h-full border-none pointer-events-none"
          title="Live2D Avatar"
          sandbox="allow-scripts allow-same-origin"
        />
      )}
    </div>
  );
}
