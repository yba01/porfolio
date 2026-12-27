import assert from "node:assert/strict";
import { test } from "node:test";
import { layers, runCheck, validateWorkflow, type WorkflowNode } from "./workflow";

const nodes: WorkflowNode[] = [
  { id: "a", kind: "read", title: "Lire", after: [] },
  { id: "b", kind: "extract", title: "Extraire", after: ["a"], fields: [
    { key: "total", label: "Total", type: "number" }, { key: "nom", label: "Nom", type: "text" }] },
  { id: "c", kind: "check", title: "Comparer", after: ["b"], left: "total", op: "lte", rightKey: null, rightNumber: 100 },
  { id: "d", kind: "human", title: "Valider", after: ["c"], question: "OK ?" },
];
const swap = (id: string, patch: object) => nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) as WorkflowNode[];
const check = nodes[2] as Extract<WorkflowNode, { kind: "check" }>;
const total = (value: number | null) => [{ key: "total", label: "Total", value }];

test("accepts a valid system", () => {
  assert.deepEqual(validateWorkflow({ nodes }), []);
  assert.deepEqual(layers(nodes).map((l) => l.map((n) => n.id)), [["a"], ["b"], ["c"], ["d"]]);
});
test("rejects a cycle", () => assert.match(validateWorkflow({ nodes: swap("b", { after: ["c"] }) })[0], /cycle/));
test("rejects an unknown dependency", () => assert.match(validateWorkflow({ nodes: swap("b", { after: ["zz"] }) })[0], /inconnue/));
test("rejects a check on a text field", () => assert.match(validateWorkflow({ nodes: swap("c", { left: "nom" }) })[0], /number/));
test("rejects a system that skips human approval", () =>
  assert.ok(validateWorkflow({ nodes: swap("d", { kind: "draft", instruction: "x" }) }).some((e) => /human/.test(e))));
test("check passes, fails, and flags missing data", () => {
  assert.equal(runCheck(check, total(100)).status, "pass");
  assert.equal(runCheck(check, total(101)).status, "fail");
  assert.equal(runCheck(check, total(null)).status, "missing");
});
test("equality tolerates float rounding", () =>
  assert.equal(runCheck({ ...check, op: "eq", rightNumber: 0.3 }, total(0.1 + 0.2)).status, "pass"));
