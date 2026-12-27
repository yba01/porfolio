/** Runs each scenario for real (paid API calls) and saves the event log that the site replays. */
import { writeFile } from "node:fs/promises";
import { scenarios } from "../content/scenarios";
import { runSystem } from "../lib/engine";
import type { Recording, RunEvent } from "../lib/workflow";

const only = process.argv.slice(2);
const selected = scenarios.filter((s) => only.length === 0 || only.includes(s.id));

const results = await Promise.allSettled(
  selected.map(async (s) => {
    const events: RunEvent[] = [];
    await runSystem(s.problem, s.input, (e) => events.push(e));
    const recording: Recording = { source: "run", scenario: s.id, problem: s.problem, input: s.input, recordedAt: new Date().toISOString(), events };
    await writeFile(`recordings/${s.id}.json`, JSON.stringify(recording, null, 2) + "\n");
    const cost = events.reduce((sum, e) => sum + ("usage" in e && e.usage ? e.usage.costUsd : 0), 0);
    console.log(`${s.id}: ${events.at(-1)!.t} ms, $${cost.toFixed(4)}`);
  }),
);
results.forEach((r, i) => {
  if (r.status === "rejected") {
    console.error(`${selected[i].id}:`, r.reason);
    process.exitCode = 1;
  }
});
