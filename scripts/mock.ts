/** Writes hand-written stand-ins for scenarios that have no real recording yet. Never overwrites a real run. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { scenarios } from "../content/scenarios";
import { runCheck, validateWorkflow, type NodeOutput, type Recording, type RunEvent, type WorkflowNode } from "../lib/workflow";

type Out = Record<string, NodeOutput>;
const mocks: Record<string, { nodes: WorkflowNode[]; outputs: Out }> = {
  emails: {
    nodes: [
      { id: "n1", kind: "read", title: "Lire l'e-mail", after: [] },
      { id: "n2", kind: "classify", title: "Trier la demande", after: ["n1"], categories: ["Produit abîmé", "Retard", "Question", "Autre"] },
      { id: "n3", kind: "extract", title: "Relever les faits", after: ["n1"], fields: [
        { key: "commande", label: "Commande", type: "text" }, { key: "montant", label: "Montant (€)", type: "number" }, { key: "echeance", label: "Échéance", type: "text" }] },
      { id: "n4", kind: "draft", title: "Préparer la réponse", after: ["n2", "n3"], instruction: "Répondre au client" },
      { id: "n5", kind: "human", title: "Relire et envoyer", after: ["n4"], question: "Envoyer cette réponse à la cliente ?" },
    ],
    outputs: {
      n2: { kind: "classify", category: "Produit abîmé", reason: "La verseuse est arrivée fendue." },
      n3: { kind: "extract", fields: [{ key: "commande", label: "Commande", value: "48213" }, { key: "montant", label: "Montant (€)", value: 89.9 }, { key: "echeance", label: "Échéance", value: "samedi" }] },
      n4: { kind: "draft", text: "Bonjour Claire,\n\nNous sommes désolés pour la verseuse fendue de votre commande 48213, et pour notre absence de réponse la semaine dernière.\n\nNous avons bien noté que vous en avez besoin pour samedi. Un conseiller vérifie si un renvoi est possible d'ici là. Sinon, nous étudierons le remboursement des 89,90 €.\n\nLe service client" },
    },
  },
  factures: {
    nodes: [
      { id: "n1", kind: "read", title: "Lire les documents", after: [] },
      { id: "n2", kind: "extract", title: "Relever les totaux", after: ["n1"], fields: [
        { key: "total_facture", label: "Facturé", type: "number" }, { key: "total_commande", label: "Commandé", type: "number" }] },
      { id: "n3", kind: "check", title: "Comparer les montants", after: ["n2"], left: "total_facture", op: "eq", rightKey: "total_commande", rightNumber: null },
      { id: "n4", kind: "draft", title: "Expliquer l'écart", after: ["n3"], instruction: "Écrire au fournisseur" },
      { id: "n5", kind: "human", title: "Décider", after: ["n4"], question: "Contester la facture auprès du fournisseur ?" },
    ],
    outputs: {
      n2: { kind: "extract", fields: [{ key: "total_facture", label: "Facturé", value: 586 }, { key: "total_commande", label: "Commandé", value: 562 }] },
      n4: { kind: "draft", text: "Bonjour,\n\nVotre facture F-2291 s'élève à 586,00 € HT, alors que notre commande BC-0774 prévoit 562,00 €.\n\nL'écart de 24,00 € vient des ramettes A4 : 5,20 € facturés l'unité, contre 4,60 € commandés. Pouvez-vous corriger la facture ou nous expliquer ce changement de prix ?\n\nCordialement" },
    },
  },
  maintenance: {
    nodes: [
      { id: "n1", kind: "read", title: "Lire le message", after: [] },
      { id: "n2", kind: "extract", title: "Localiser la panne", after: ["n1"], fields: [
        { key: "lieu", label: "Lieu", type: "text" }, { key: "equipement", label: "Équipement", type: "text" }, { key: "rappel", label: "Rappeler", type: "text" }] },
      { id: "n3", kind: "classify", title: "Évaluer l'urgence", after: ["n1"], categories: ["Danger immédiat", "Prioritaire", "Normal"] },
      { id: "n4", kind: "draft", title: "Écrire la fiche", after: ["n2", "n3"], instruction: "Rédiger la fiche d'intervention" },
      { id: "n5", kind: "human", title: "Planifier", after: ["n4"], question: "Transmettre cette fiche au technicien ?" },
    ],
    outputs: {
      n2: { kind: "extract", fields: [{ key: "lieu", label: "Lieu", value: "Les Tilleuls, bâtiment B" }, { key: "equipement", label: "Équipement", value: "Ascenseur" }, { key: "rappel", label: "Rappeler", value: "01 99 00 12 34" }] },
      n3: { kind: "classify", category: "Prioritaire", reason: "Une personne en fauteuil roulant est bloquée chez elle." },
      n4: { kind: "draft", text: "Ascenseur bloqué au 3e étage, résidence Les Tilleuls, bâtiment B. Personne à l'intérieur.\n\nÀ traiter avant demain 9 h : une habitante du 5e, en fauteuil roulant, a un rendez-vous médical.\n\nTroisième panne ce mois-ci : chercher la cause, pas seulement remettre en service.\n\nContact : gardien, 01 99 00 12 34." },
    },
  },
};

for (const s of scenarios) {
  const path = `recordings/${s.id}.json`;
  if (existsSync(path) && (JSON.parse(readFileSync(path, "utf8")) as Recording).source === "run") continue;
  const { nodes, outputs } = mocks[s.id];
  const errors = validateWorkflow({ nodes });
  if (errors.length) throw new Error(`${s.id}: ${errors.join(" ")}`);

  const usage = { model: "mock", inputTokens: 0, outputTokens: 0, costUsd: 0 };
  const events: RunEvent[] = [{ t: 0, type: "design.start" }, { t: 6000, type: "design.done", workflow: { nodes }, attempts: 1, usage }];
  const end = new Map<string, number>();
  for (const n of nodes) {
    const t = Math.max(6000, ...n.after.map((d) => end.get(d)!));
    if (n.kind === "human") { events.push({ t, type: "human.wait", id: n.id }); continue; }
    const words = s.input.split(/\s+/).length;
    const lines = s.input.split("\n").filter((l) => l.trim()).length;
    const fields = Object.values(outputs).flatMap((o) => (o.kind === "extract" ? o.fields : []));
    const output: NodeOutput = n.kind === "read" ? { kind: "read", words, lines } : n.kind === "check" ? runCheck(n, fields) : outputs[n.id];
    const done = t + { read: 900, check: 900, extract: 3200, classify: 2500, draft: 4500 }[n.kind];
    end.set(n.id, done);
    events.push({ t, type: "node.start", id: n.id }, { t: done, type: "node.done", id: n.id, output, usage: null });
  }
  events.sort((a, b) => a.t - b.t);
  const recording: Recording = { source: "mock", scenario: s.id, problem: s.problem, input: s.input, recordedAt: null, events };
  writeFileSync(path, JSON.stringify(recording, null, 2) + "\n");
}
