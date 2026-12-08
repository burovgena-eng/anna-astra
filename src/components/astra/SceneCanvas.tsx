'use client';

import { useEffect, useRef } from 'react';
import { setStatusSink } from '@/lib/astra/engine';
import type { AstraWorld } from '@/lib/astra/world';
import { createWorld } from '@/lib/astra/world';

interface SceneCanvasProps {
  worldRef: React.MutableRefObject<AstraWorld | null>;
  onReady?: () => void;
  onFail?: (message: string) => void;
}

/**
 * Fixed full-screen WebGL canvas hosting the cinematic "Immersion" scene.
 * The world is created client-side only and fully disposed on unmount.
 */
export default function SceneCanvas({ worldRef, onReady, onFail }: SceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readyCb = useRef(onReady);
  const failCb = useRef(onFail);

  useEffect(() => {
    readyCb.current = onReady;
    failCb.current = onFail;
  }, [onReady, onFail]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setStatusSink(msg => {
      const w = window as unknown as { __astraStatus?: string[] };
      if (!w.__astraStatus) w.__astraStatus = [];
      w.__astraStatus.push(msg);
      if (msg.startsWith('✗')) failCb.current?.(msg);
    });

    let world: AstraWorld | null = null;
    try {
      world = createWorld(canvas, { onReady: () => readyCb.current?.() });
      worldRef.current = world;
      world.whenReady.then(() => readyCb.current?.());
    } catch (e) {
      console.warn('[Astra] движок не запустился:', e);
      const msg = '✗ 3D-мир: ' + (e instanceof Error ? e.message : String(e));
      const w = window as unknown as { __astraStatus?: string[] };
      if (!w.__astraStatus) w.__astraStatus = [];
      w.__astraStatus.push(msg);
      failCb.current?.(msg);
    }

    return () => {
      try { world?.dispose(); } catch { /* noop */ }
      worldRef.current = null;
    };
  }, []);

  return (
    <canvas
      id="sky"
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }}
    />
  );
}
