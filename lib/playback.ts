import type { NodeOutput, Recording, RunEvent, Workflow } from "./workflow";

const TARGET_MS = 9_000;

export function playback(recording: Recording) {
  const duration = recording.events.at(-1)!.t;
  const speed = Math.max(1, duration / TARGET_MS);
  return { duration, speed, at: recording.events.map((e) => e.t / speed) };
}

export type RunState = {
  workflow: Workflow | null;
  running: Set<string>;
  outputs: Map<string, NodeOutput>;
  waiting: string | null;
  costUsd: number;
};

/** The whole interface is a pure function of the events seen so far. */
export function reduceRun(events: RunEvent[]): RunState {
  const state: RunState = { workflow: null, running: new Set(), outputs: new Map(), waiting: null, costUsd: 0 };
  for (const e of events) {
    if ("usage" in e && e.usage) state.costUsd += e.usage.costUsd;
    if (e.type === "design.done") state.workflow = e.workflow;
    if (e.type === "node.start") state.running.add(e.id);
    if (e.type === "node.done") {
      state.running.delete(e.id);
      state.outputs.set(e.id, e.output);
    }
    if (e.type === "human.wait") state.waiting = e.id;
  }
  return state;
}
