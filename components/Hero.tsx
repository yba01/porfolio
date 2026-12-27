"use client";
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";

const REST = 0.44;
const WORDS = ["AI", "Engineer"];
/** Tilt (deg), vertical shift (em) and width for each letter while it is still on the messy side. */
const MESS = [[-13, 0.06, 90], [9, -0.1, 125], [-8, 0.1, 70], [14, -0.07, 120], [-11, 0.05, 85], [7, 0.12, 125], [-15, -0.05, 75], [10, 0.08, 115], [-7, -0.1, 90], [12, 0.04, 125]];

export function Hero({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const gate = useRef({ now: 1, goal: 1, touched: false });

  useEffect(() => {
    const el = root.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const letters = [...el.querySelectorAll<HTMLElement>("[data-letter]")];
    let storm: Awaited<ReturnType<typeof load>> | null = null;
    let disposed = false;
    let visible = true;
    let frame = 0;
    let last = 0;
    let time = 20;
    let centers: number[] = [];
    let pointer: { x: number; y: number } | null = null;

    async function load() {
      const { createStorm } = await import("./storm");
      return createStorm(canvas.current!);
    }
    const measure = () => {
      const box = el.getBoundingClientRect();
      storm?.resize(box.width, box.height);
      centers = letters.map((l) => {
        let x = l.offsetWidth / 2;
        for (let n: HTMLElement | null = l; n && n !== el; n = n.offsetParent as HTMLElement | null) x += n.offsetLeft;
        return x / box.width;
      });
    };
    const tick = (ms: number) => {
      const dt = Math.min(0.05, last ? (ms - last) / 1000 : 0.016);
      last = ms;
      const g = gate.current;
      g.now = still ? g.goal : g.now + (g.goal - g.now) * (1 - Math.exp(-dt * (g.touched ? 16 : 2.4)));
      el.style.setProperty("--g", String(g.now));
      handle.current!.setAttribute("aria-valuenow", String(Math.round((1 - g.now) * 100)));
      letters.forEach((l, i) => l.classList.toggle("set", centers[i] > g.now));
      if (!still) time += dt;
      storm?.render(time, dt, g.now, pointer, still);
      if (visible && !document.hidden) frame = requestAnimationFrame(tick);
      else frame = 0;
    };
    const wake = () => {
      if (!frame && !disposed) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    };
    const move = (e: globalThis.PointerEvent) => {
      const box = el.getBoundingClientRect();
      pointer = e.pointerType === "mouse" ? { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height } : null;
    };
    const leave = () => { pointer = null; };

    const resize = new ResizeObserver(measure);
    resize.observe(el);
    document.fonts.ready.then(measure);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    });
    seen.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", wake);
    wake();

    let intro: ReturnType<typeof setTimeout>;
    const start = () => {
      intro = setTimeout(() => { if (!gate.current.touched) gate.current.goal = REST; }, still ? 0 : 1300);
    };
    load().then((s) => {
      if (disposed) return s.dispose();
      storm = s;
      measure();
      el.classList.add("ready");
      start();
    }).catch(start); // No WebGL: the colour split and the title still work.

    return () => {
      disposed = true;
      clearTimeout(intro);
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", wake);
      storm?.dispose();
    };
  }, []);

  const set = (value: number) => {
    gate.current.goal = Math.min(0.97, Math.max(0.03, value));
    gate.current.touched = true;
    root.current!.classList.add("touched");
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = root.current!.getBoundingClientRect();
    set((e.clientX - box.left) / box.width);
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key];
    if (!step) return;
    e.preventDefault();
    set(gate.current.goal + step);
  };

  let n = 0;
  return (
    <section className="hero" ref={root} style={{ "--g": 1 } as React.CSSProperties}>
      <div className="calm" />
      <canvas ref={canvas} aria-hidden="true" />
      {children}
      <h1 aria-label="AI Engineer & Systems Builder">
        <span className="giant" aria-hidden="true">
          {WORDS.map((word) => (
            <span className="word" key={word}>
              {[...word].map((letter) => {
                const i = n++;
                const [r, y, w] = MESS[i];
                return (
                  <span key={i} data-letter style={{ "--r": `${r}deg`, "--y": `${y}em`, "--w": w } as React.CSSProperties}>{letter}</span>
                );
              })}
            </span>
          ))}
        </span>
      </h1>
      <div
        className="gate" ref={handle} role="slider" tabIndex={0} aria-label="Part de l'écran mise en ordre par le système"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} onKeyDown={key} onPointerMove={drag}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); }}
      >
        <span className="knob">
          <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M15 12l-8 8 8 8M25 12l8 8-8 8" /></svg>
        </span>
        <span className="hint">Glissez</span>
      </div>
    </section>
  );
}
