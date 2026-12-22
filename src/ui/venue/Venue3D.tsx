import { useEffect, useRef, useState } from 'react';
import type { VenuePartId } from '../../engine';
import type { CameraPreset, SceneModel, VenueScene } from './scene3d';

interface Props {
  model: SceneModel;
  onSelect: (id: VenuePartId | 'level') => void;
  /** Shown when WebGL is missing or the 3D code cannot load. */
  onFail: (reason: string) => void;
  summary: string;
  lowQuality: boolean;
}

const BUTTON = 'rounded border px-2.5 py-1 text-[11px] font-bold';

/** Loads Three.js on demand and shows the 3D venue with camera buttons. */
export default function Venue3D({ model, onSelect, onFail, summary, lowQuality }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<VenueScene | null>(null);
  const [ready, setReady] = useState(false);
  const callbacks = useRef({ onSelect, onFail });
  callbacks.current = { onSelect, onFail };

  useEffect(() => {
    let cancelled = false;
    void import('./scene3d')
      .then(({ createVenueScene }) => {
        if (cancelled || !host.current) return;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        scene.current = createVenueScene(host.current, (id) => callbacks.current.onSelect(id), reduced, lowQuality);
        setReady(true);
      })
      .catch(() => callbacks.current.onFail('The 3D view could not load on this device. Showing the 2D view.'));
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
      setReady(false);
    };
  }, [lowQuality]);

  useEffect(() => {
    if (ready) scene.current?.update(model);
  }, [ready, model]);

  const button = (label: string, run: (s: VenueScene) => void) => (
    <button
      key={label}
      type="button"
      className={BUTTON}
      style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
      onClick={() => scene.current && run(scene.current)}
    >
      {label}
    </button>
  );

  return (
    <div className="flex h-full w-full flex-col">
      <div ref={host} className="min-h-0 flex-1" role="img" aria-label={summary}>
        {!ready && <p className="p-4 text-xs">Loading the 3D model…</p>}
      </div>
      <div className="flex flex-wrap gap-1.5 p-2" role="group" aria-label="3D camera">
        {(['overview', 'court', 'stands', 'top'] as CameraPreset[]).map((p) => button(p[0]!.toUpperCase() + p.slice(1), (s) => s.preset(p)))}
        {button('⟲ Turn left', (s) => s.rotate(-Math.PI / 8))}
        {button('⟳ Turn right', (s) => s.rotate(Math.PI / 8))}
        {button('＋ Zoom in', (s) => s.zoom(0.8))}
        {button('－ Zoom out', (s) => s.zoom(1.25))}
      </div>
    </div>
  );
}
