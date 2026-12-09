'use client';

import { useEffect, useRef } from 'react';
import type { AstraWorld } from '@/lib/astra/world';

interface SceneCanvasProps {
  worldRef: React.MutableRefObject<AstraWorld | null>;
  visible: boolean;
  onReady?: () => void;
  onFail?: (message: string) => void;
}

/**
 * Fixed full-screen WebGL canvas hosting the cinematic "Immersion" scene.
 * The world is created client-side only and fully disposed on unmount.
 */
export default function SceneCanvas({ worldRef, visible, onReady, onFail }: SceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readyCb = useRef(onReady);
  const failCb = useRef(onFail);

  useEffect(() => {
    readyCb.current = onReady;
    failCb.current = onFail;
  }, [onReady, onFail]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let disposed = false;
    let lost = false;
    let world: AstraWorld | null = null;
    const report = (msg: string) => {
      const w = window as unknown as { __astraStatus?: string[] };
      if (!w.__astraStatus) w.__astraStatus = [];
      w.__astraStatus.push(msg);
    };
    const contextLost = () => {
      lost = true;
      world?.setPaused(true);
      failCb.current?.('Потерян контекст WebGL');
    };
    canvas.addEventListener('webglcontextlost', contextLost);
    const init = async () => {
      const [{ createWorld }, { setStatusSink }] = await Promise.all([import('@/lib/astra/world'), import('@/lib/astra/engine')]);
      if (disposed) return;
      setStatusSink(report);
      world = createWorld(canvas);
      worldRef.current = world;
      await world.whenReady;
      if (!disposed && !lost) readyCb.current?.();
    };
    const launch = window.setTimeout(() => {
      void init().catch(error => {
        if (disposed) return;
        const message = '✗ 3D-мир: ' + String(error);
        report(message);
        failCb.current?.(message);
      });
    }, 100);

    return () => {
      disposed = true;
      window.clearTimeout(launch);
      canvas.removeEventListener('webglcontextlost', contextLost);
      try { world?.dispose(); } catch { /* noop */ }
      worldRef.current = null;
    };
  }, []);

  return (
    <canvas
      id="sky"
      ref={canvasRef}
      aria-hidden="true"
      style={{ opacity: visible ? 1 : 0 }}
    />
  );
}
