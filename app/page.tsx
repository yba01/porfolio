import { Hero } from "@/components/Hero";
import { Stage } from "@/components/Stage";
import { scenarios } from "@/content/scenarios";
import { projects, site } from "@/content/site";
import type { Recording } from "@/lib/workflow";
import emails from "@/recordings/emails.json";
import factures from "@/recordings/factures.json";
import maintenance from "@/recordings/maintenance.json";

const recordings = { emails, factures, maintenance } as unknown as Record<string, Recording>;
const demos = scenarios.map(({ id, label, inputLabel }) => ({ id, label, inputLabel, recording: recordings[id] }));

const Todo = ({ children }: { children: string }) => <span className="todo">{children} (à compléter)</span>;

export default function Page() {
  return (
    <main>
      <Hero>
        <header className="top">
          <p>{site.name ?? "Votre nom"}</p>
          <nav>
            <a href="#demo">Démo</a>
            <a href="#projets">Projets</a>
            <a href="#contact">Contact</a>
          </nav>
        </header>
        <p className="promise">{site.promise}</p>
      </Hero>
      <Stage demos={demos} />

      <section className="projects" id="projets">
        <h2>Projets</h2>
        {projects.map((p, i) => (
          <article key={p?.name ?? i}>
            {p ? (
              <>
                <h3>{p.href ? <a href={p.href}>{p.name}</a> : p.name}</h3>
                <p className="lead">{p.problem}</p>
                <div>
                  <p>{p.result}</p>
                  <p className="stack">{p.stack}</p>
                </div>
              </>
            ) : (
              <h3><Todo>{`Projet ${i + 1}`}</Todo></h3>
            )}
          </article>
        ))}
      </section>

      <section className="contact" id="contact">
        <h2>Vous avez un problème à me confier ?</h2>
        <p>{site.promise}</p>
        <ul>
          {site.links.map((l) => <li key={l.label}>{l.href ? <a href={l.href}>{l.label}</a> : <Todo>{l.label}</Todo>}</li>)}
        </ul>
      </section>
    </main>
  );
}
