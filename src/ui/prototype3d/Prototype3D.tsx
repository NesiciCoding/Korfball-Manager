import { useEffect, useRef, useState } from 'react';
import type { createMatchScene, CameraMode, Metrics, Quality } from './scene';
import { KORF, sequenceAt } from './sim';
import { holdsTarget, summarizeFrames, type BenchmarkResult } from './benchmark';

const BUTTON = 'rounded border px-3 py-1.5 text-xs font-bold';

/** Top-down canvas fallback for devices without WebGL. */
function TopDown({ playing }: { playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (playing) time.current += Math.min(0.1, (now - last) / 1000);
      last = now;
      const { players, ball } = sequenceAt(time.current);
      const sx = (x: number) => (x + 20) * 20;
      const sz = (z: number) => (z + 10) * 20;
      ctx.fillStyle = '#2f7fc4';
      ctx.fillRect(0, 0, 800, 400);
      ctx.strokeStyle = '#fff';
      ctx.strokeRect(1, 1, 798, 398);
      ctx.beginPath();
      ctx.moveTo(400, 0);
      ctx.lineTo(400, 400);
      ctx.stroke();
      const dot = (x: number, z: number, r: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sx(x), sz(z), r, 0, Math.PI * 2);
        ctx.fill();
      };
      dot(KORF.x, KORF.z, 7, '#f59e0b');
      dot(-KORF.x, KORF.z, 7, '#f59e0b');
      players.forEach((p) => dot(p.pos.x, p.pos.z, p.female ? 8 : 10, p.attacker ? '#dc2626' : '#f8fafc'));
      dot(ball.x, ball.z, 3 + ball.y, '#fde047');
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  return <canvas ref={ref} width={800} height={400} className="w-full" role="img" aria-label="Top-down view of the scripted 4 against 4 sequence" />;
}

/** Research spike for a 3D match view. Open with `?proto3d` in the address. */
export default function Prototype3D() {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createMatchScene> | null>(null);
  const [quality, setQuality] = useState<Quality>('high');
  const [camera, setCamera] = useState<CameraMode>('broadcast');
  const [playing, setPlaying] = useState(true);
  const [flat, setFlat] = useState(false);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [bench, setBench] = useState<Quality | null>(null);
  const [results, setResults] = useState<BenchmarkResult[]>([]);
  const frames = useRef<number[]>([]);

  // Each quality runs for ten seconds; the first two are warm-up and are not counted.
  useEffect(() => {
    if (!bench) return;
    const warmup = window.setTimeout(() => (frames.current = []), 2000);
    const done = window.setTimeout(() => {
      setResults((old) => [...old, summarizeFrames(bench, frames.current)]);
      setBench(bench === 'high' ? 'low' : null);
      if (bench === 'high') setQuality('low');
    }, 10000);
    const abort = () => document.hidden && setBench(null);
    document.addEventListener('visibilitychange', abort);
    return () => {
      window.clearTimeout(warmup);
      window.clearTimeout(done);
      document.removeEventListener('visibilitychange', abort);
    };
  }, [bench]);

  const startBenchmark = () => {
    setResults([]);
    setFlat(false);
    setPlaying(true);
    setCamera('broadcast');
    setQuality('high');
    setBench('high');
  };

  const fullMatch = bench !== null;
  useEffect(() => {
    if (flat) return;
    let cancelled = false;
    void import('./scene')
      .then(({ createMatchScene }) => {
        if (cancelled || !host.current) return;
        scene.current = createMatchScene(host.current, quality, setMetrics, fullMatch, (ms) => frames.current.push(ms));
        scene.current.setCamera(camera);
        scene.current.setPlaying(playing);
      })
      .catch(() => setFlat(true));
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
    };
    // Camera and play state are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quality, flat, fullMatch]);
  useEffect(() => scene.current?.setCamera(camera), [camera]);
  useEffect(() => void scene.current?.setPlaying(playing), [playing]);

  const button = (label: string, active: boolean, onClick: () => void) => (
    <button type="button" className={BUTTON} aria-pressed={active} onClick={onClick} style={{ borderColor: 'var(--km-border)', backgroundColor: active ? 'var(--km-accent)' : 'var(--km-surface)', color: active ? 'var(--km-accent-ink)' : 'var(--km-text)' }}>
      {label}
    </button>
  );

  return (
    <main className="mx-auto max-w-5xl space-y-2 p-3">
      <h1 className="text-lg font-black">3D match prototype</h1>
      <p className="text-xs" style={{ color: 'var(--km-text-muted)' }}>
        Scripted 4 against 4 on one half of a true-scale 40 × 20 m court, korf at 3.5 m. It does not use the match engine or your save.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {button(playing ? 'Pause' : 'Play', false, () => setPlaying(!playing))}
        {button('Broadcast camera', camera === 'broadcast', () => setCamera('broadcast'))}
        {button('Orbit camera', camera === 'orbit', () => setCamera('orbit'))}
        {button('High quality', quality === 'high', () => setQuality('high'))}
        {button('Low quality', quality === 'low', () => setQuality('low'))}
        {button('2D fallback', flat, () => setFlat(!flat))}
        {button(bench ? `Measuring ${bench} quality…` : 'Run 20 s benchmark', bench !== null, startBenchmark)}
      </div>
      {flat ? <TopDown playing={playing} /> : <div ref={host} className="h-[60vh] min-h-72 overflow-hidden rounded-lg" role="img" aria-label="3D view of the scripted sequence" />}
      {!flat && metrics && (
        <p className="font-mono text-xs" role="status">
          {metrics.label} · goals {metrics.goals} · {metrics.fps} fps · {metrics.drawCalls} draw calls · {metrics.triangles} triangles
        </p>
      )}
      {results.length > 0 && !bench && (
        <section aria-label="Benchmark result" className="space-y-1">
          <p className="text-xs font-bold">
            {holdsTarget(results)
              ? 'This device holds 30 fps with 16 players on low quality.'
              : 'This device does not hold 30 fps with 16 players on low quality.'}
          </p>
          <textarea
            readOnly
            rows={5}
            aria-label="Result to copy"
            className="w-full rounded border p-2 font-mono text-xs"
            style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
            value={[
              ...results.map((r) => `${r.quality}: ${r.average} fps average, ${r.slowest} fps in slow frames (16 players)`),
              `screen ${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`,
              navigator.userAgent,
            ].join('\n')}
          />
        </section>
      )}
    </main>
  );
}
