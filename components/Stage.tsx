"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { playback, reduceRun, type RunState } from "@/lib/playback";
import { layers, type NodeKind, type NodeOutput, type Recording, type WorkflowNode } from "@/lib/workflow";

type Demo = { id: string; label: string; inputLabel: string; recording: Recording };

const WHO: Record<NodeKind, string> = { read: "Code", extract: "Modèle IA", classify: "Modèle IA", check: "Code", draft: "Modèle IA", human: "Vous" };
const CHECK = { pass: "Conforme", fail: "Écart détecté", missing: "Incomplet" };
const fr = (v: number, digits = 2) => v.toLocaleString("fr-FR", { maximumFractionDigits: digits });
const keepWords = (s: string) => s.replaceAll("e-mail", "e\u2011mail").replace(/ ([?!:;€])/g, "\u00a0$1");

export function Stage({ demos }: { demos: Demo[] }) {
  const box = useRef<HTMLElement>(null);
  const [started, setStarted] = useState(false);
  const [run, setRun] = useState({ index: 0, attempt: 0 });
  const demo = demos[run.index];

  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && setStarted(true), { threshold: 0.3 });
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);

  return (
    <section className="stage" id="demo" ref={box} aria-label="Démonstration">
      <nav className="tabs" aria-label="Choisir un problème">
        {demos.map((d, i) => (
          <button key={d.id} aria-pressed={i === run.index} onClick={() => setRun((r) => ({ index: i, attempt: r.attempt + 1 }))}>{d.label}</button>
        ))}
      </nav>
      <Player key={`${demo.id}-${run.attempt}`} demo={demo} started={started} onReplay={() => setRun((r) => ({ ...r, attempt: r.attempt + 1 }))} />
    </section>
  );
}

/** Splits the document around the values the system actually extracted, so they can be marked in place. */
function mark(text: string, state: RunState) {
  const spans: [number, number][] = [];
  for (const output of state.outputs.values()) {
    if (output.kind !== "extract") continue;
    for (const { value } of output.fields) {
      if (value === null) continue;
      const forms = typeof value === "number" ? [value.toLocaleString("fr-FR", { minimumFractionDigits: 2 }), fr(value)] : [value];
      for (const form of forms) {
        const at = text.toLowerCase().indexOf(form.toLowerCase());
        if (at < 0) continue;
        if (!spans.some(([a, b]) => at < b && at + form.length > a)) spans.push([at, at + form.length]);
        break;
      }
    }
  }
  spans.sort((a, b) => a[0] - b[0]);
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  spans.forEach(([a, b], i) => {
    parts.push(text.slice(cursor, a), <mark key={a} style={{ animationDelay: `${i * 180}ms` }}>{text.slice(a, b)}</mark>);
    cursor = b;
  });
  return [...parts, text.slice(cursor)];
}

function Result({ output }: { output: NodeOutput }) {
  switch (output.kind) {
    case "read": return <>{output.words} mots</>;
    case "extract": return <>{output.fields.map((f) => (f.value === null ? "absent" : typeof f.value === "number" ? fr(f.value) : f.value)).join(" · ")}</>;
    case "classify": return <>{output.category}</>;
    case "check": return <>{output.detail}</>;
    case "draft": return <>Prêt à relire</>;
  }
}

function Machine({ nodes, state, decided }: { nodes: WorkflowNode[]; state: RunState; decided: boolean }) {
  const status = (id: string) =>
    state.waiting === id ? (decided ? "done" : "waiting") : state.outputs.has(id) ? "done" : state.running.has(id) ? "running" : "idle";
  return (
    <ol>
      {layers(nodes).map((layer, depth) => (
        <li key={depth} style={{ animationDelay: `${depth * 110}ms` }}>
          {layer.map((n) => {
            const output = state.outputs.get(n.id);
            return (
              <div key={n.id} className={`step ${status(n.id)}`}>
                <small>{WHO[n.kind]}</small>
                <strong>{n.title}</strong>
                <span>{output ? <Result output={output} /> : status(n.id) === "waiting" ? "À vous de décider" : "\u00a0"}</span>
              </div>
            );
          })}
        </li>
      ))}
    </ol>
  );
}

function Player({ demo, started, onReplay }: { demo: Demo; started: boolean; onReplay: () => void }) {
  const { recording } = demo;
  const timing = useMemo(() => playback(recording), [recording]);
  const [seen, setSeen] = useState(0);
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);

  useEffect(() => {
    if (!started) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSeen(recording.events.length);
      return;
    }
    const timers = timing.at.map((ms, i) => setTimeout(() => setSeen(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [recording, timing, started]);

  const state = useMemo(() => reduceRun(recording.events.slice(0, seen)), [recording, seen]);
  const outputs = [...state.outputs.values()];
  const draft = outputs.find((o) => o.kind === "draft");
  const verdict = outputs.flatMap((o) => (o.kind === "classify" ? [o.category] : o.kind === "check" ? [CHECK[o.status]] : [])).at(-1);
  const human = state.workflow?.nodes.find((n) => n.id === state.waiting);

  return (
    <>
      <h2 className="sentence">{keepWords(recording.problem)}</h2>

      <div className="bench">
        <figure className="sheet in">
          <figcaption>{demo.inputLabel}</figcaption>
          <div className="text">{mark(recording.input, state)}</div>
          {verdict && <span className="stamp">{verdict}</span>}
        </figure>

        <div className="machine">
          {state.workflow
            ? <Machine nodes={state.workflow.nodes} state={state} decided={decision !== null} />
            : <p className="thinking">L'IA conçoit le système<i /><i /><i /></p>}
        </div>

        <div className="outbox">
          {draft?.kind === "draft" ? (
            <figure className={`sheet out ${decision ?? ""}`}>
              <figcaption>Préparé par le système</figcaption>
              <div className="text">{keepWords(draft.text)}</div>
              {decision && <span className="stamp big">{decision === "approved" ? "Validé" : "Refusé"}</span>}
            </figure>
          ) : <div className="slot" aria-hidden="true" />}
        </div>
      </div>

      <div className="bar">
        <div className="decide" role="status">
          {decision ? <p>{decision === "approved" ? "Validé. C'est une démo, rien n'est envoyé." : "Refusé. Le dossier revient à l'équipe."}</p>
            : human?.kind === "human" ? <p>{keepWords(human.question)}</p>
            : <p className="quiet">{state.workflow ? "Le système travaille" : "Un problème entre, un système en sort"}</p>}
        </div>
        {human && !decision ? (
          <div className="actions">
            <button className="yes" onClick={() => setDecision("approved")}>Valider</button>
            <button onClick={() => setDecision("rejected")}>Refuser</button>
          </div>
        ) : <div className="actions"><button onClick={onReplay}>Rejouer</button></div>}
      </div>
      <p className="source">
        {recording.source === "mock"
          ? "Exemple simulé, en attente d'enregistrement réel."
          : `Exécution réelle du ${new Date(recording.recordedAt!).toLocaleDateString("fr-FR", { timeZone: "UTC" })} : ${fr(timing.duration / 1000, 1)} s, ${fr(state.costUsd, 3)} $${timing.speed > 1.05 ? `, rejouée ×${fr(timing.speed, 1)}` : ""}.`}
      </p>
    </>
  );
}
