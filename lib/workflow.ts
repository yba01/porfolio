import { z } from "zod";

/** The closed set of blocks a system can be assembled from. Every kind has an executor in engine.ts. */
const base = {
  id: z.string().describe("Identifiant court, ex. n1"),
  title: z.string().describe("Titre concret en français, 28 caractères maximum"),
  after: z.array(z.string()).describe("Ids des blocs dont celui-ci dépend"),
};

export const NodeSchema = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("read") }),
  z.object({
    ...base,
    kind: z.literal("extract"),
    fields: z.array(
      z.object({
        key: z.string().describe("minuscules et underscores, sans accent"),
        label: z.string().describe("Libellé français court"),
        type: z.enum(["text", "number"]),
      }),
    ),
  }),
  z.object({ ...base, kind: z.literal("classify"), categories: z.array(z.string()) }),
  z.object({
    ...base,
    kind: z.literal("check"),
    left: z.string().describe("Clé d'un champ number extrait en amont"),
    op: z.enum(["lte", "gte", "eq"]),
    rightKey: z.string().nullable().describe("Autre champ number, ou null"),
    rightNumber: z.number().nullable().describe("Constante, ou null si rightKey est utilisé"),
  }),
  z.object({ ...base, kind: z.literal("draft"), instruction: z.string() }),
  z.object({ ...base, kind: z.literal("human"), question: z.string().describe("Question posée au valideur") }),
]);

export const WorkflowSchema = z.object({ nodes: z.array(NodeSchema) });

export type WorkflowNode = z.infer<typeof NodeSchema>;
export type Workflow = z.infer<typeof WorkflowSchema>;
export type NodeKind = WorkflowNode["kind"];

export type NodeOutput =
  | { kind: "read"; words: number; lines: number }
  | { kind: "extract"; fields: { key: string; label: string; value: string | number | null }[] }
  | { kind: "classify"; category: string; reason: string }
  | { kind: "check"; status: "pass" | "fail" | "missing"; detail: string }
  | { kind: "draft"; text: string };

export type Usage = { model: string; inputTokens: number; outputTokens: number; costUsd: number };

/** Everything the interface shows is derived from this log. `t` is milliseconds since the start of the run. */
export type RunEvent =
  | { t: number; type: "design.start" }
  | { t: number; type: "design.done"; workflow: Workflow; attempts: number; usage: Usage }
  | { t: number; type: "node.start"; id: string }
  | { t: number; type: "node.done"; id: string; output: NodeOutput; usage: Usage | null }
  | { t: number; type: "human.wait"; id: string };

export type Recording = {
  /** "mock" files are hand-written stand-ins: the site labels them and hides time and cost. */
  source: "run" | "mock";
  scenario: string;
  problem: string;
  input: string;
  recordedAt: string | null;
  events: RunEvent[];
};

/** All transitive dependencies of a node. Assumes an acyclic graph. */
export function upstream(nodes: WorkflowNode[], id: string): Set<string> {
  const seen = new Set<string>();
  const visit = (current: string) => {
    for (const dep of nodes.find((n) => n.id === current)?.after ?? []) {
      if (!seen.has(dep)) {
        seen.add(dep);
        visit(dep);
      }
    }
  };
  visit(id);
  return seen;
}

/** Groups nodes by depth. Throws on a cycle or an unknown dependency. */
export function layers(nodes: WorkflowNode[]): WorkflowNode[][] {
  const placed = new Set<string>();
  const result: WorkflowNode[][] = [];
  while (placed.size < nodes.length) {
    const layer = nodes.filter((n) => !placed.has(n.id) && n.after.every((d) => placed.has(d)));
    if (layer.length === 0) throw new Error("cycle ou dépendance inconnue");
    layer.forEach((n) => placed.add(n.id));
    result.push(layer);
  }
  return result;
}

/** Rules a schema cannot express. Returned as sentences so the model can correct itself. */
export function validateWorkflow({ nodes }: Workflow): string[] {
  const errors: string[] = [];
  if (nodes.length < 4 || nodes.length > 6) errors.push("Il faut entre 4 et 6 blocs.");
  if (new Set(nodes.map((n) => n.id)).size !== nodes.length) return [...errors, "Les ids doivent être uniques."];
  try {
    layers(nodes);
  } catch {
    return [...errors, "Le graphe contient un cycle ou une dépendance inconnue."];
  }

  const roots = nodes.filter((n) => n.after.length === 0);
  if (roots.length !== 1 || roots[0].kind !== "read" || nodes.filter((n) => n.kind === "read").length !== 1)
    errors.push("Le seul bloc sans dépendance doit être l'unique bloc read.");

  const sinks = nodes.filter((n) => !nodes.some((m) => m.after.includes(n.id)));
  if (sinks.length !== 1 || sinks[0].kind !== "human" || nodes.filter((n) => n.kind === "human").length !== 1)
    errors.push("Le seul bloc final doit être l'unique bloc human.");

  const keys = nodes.flatMap((n) => (n.kind === "extract" ? n.fields.map((f) => f.key) : []));
  if (new Set(keys).size !== keys.length) errors.push("Les clés des champs extraits doivent être uniques.");

  for (const node of nodes) {
    if (node.kind === "extract") {
      if (node.fields.length < 1 || node.fields.length > 6) errors.push(`${node.id} : 1 à 6 champs.`);
      if (node.fields.some((f) => !/^[a-z][a-z0-9_]*$/.test(f.key))) errors.push(`${node.id} : clé de champ invalide.`);
    }
    if (node.kind === "classify" && (node.categories.length < 2 || new Set(node.categories).size !== node.categories.length))
      errors.push(`${node.id} : au moins deux catégories distinctes.`);
    if (node.kind === "check") {
      const above = upstream(nodes, node.id);
      const numeric = new Set(
        nodes.flatMap((n) =>
          n.kind === "extract" && above.has(n.id) ? n.fields.filter((f) => f.type === "number").map((f) => f.key) : [],
        ),
      );
      if ((node.rightKey === null) === (node.rightNumber === null))
        errors.push(`${node.id} : renseigner soit rightKey, soit rightNumber.`);
      for (const key of [node.left, node.rightKey])
        if (key !== null && !numeric.has(key)) errors.push(`${node.id} : « ${key} » n'est pas un champ number extrait en amont.`);
    }
  }
  return errors;
}

type Check = Extract<WorkflowNode, { kind: "check" }>;
type Field = { key: string; label: string; value: string | number | null };

/** Plain code on purpose: comparing two numbers is not a job for a language model. */
export function runCheck(node: Check, fields: Field[]): Extract<NodeOutput, { kind: "check" }> {
  const find = (key: string) => fields.find((f) => f.key === key);
  const left = find(node.left);
  const right = node.rightKey === null ? { label: "seuil", value: node.rightNumber } : find(node.rightKey);
  if (typeof left?.value !== "number" || typeof right?.value !== "number")
    return { kind: "check", status: "missing", detail: "Donnée manquante, à vérifier par un humain" };

  const [a, b] = [left.value, right.value];
  const pass = node.op === "lte" ? a <= b : node.op === "gte" ? a >= b : Math.abs(a - b) < 0.005;
  const n = (v: number) => v.toLocaleString("fr-FR");
  const sign = pass ? { lte: "≤", gte: "≥", eq: "=" }[node.op] : { lte: ">", gte: "<", eq: "≠" }[node.op];
  return { kind: "check", status: pass ? "pass" : "fail", detail: `${left.label} ${n(a)} ${sign} ${right.label} ${n(b)}` };
}
