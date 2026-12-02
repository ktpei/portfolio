import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import { projects, type Project } from "@/content";
import { useDialogBackdrop } from "../use-dialog-backdrop";
import styles from "./projects.module.css";

function projectLinks(project: Project) {
  return [
    project.href && { label: "GitHub", href: project.href },
    project.demo && { label: "Devpost", href: project.demo.source },
  ].filter((link): link is { label: string; href: string } => Boolean(link));
}

export function ProjectDetails({ project, onPlay }: { project: Project; onPlay?: () => void }) {
  const links = projectLinks(project);
  return <>
    <h2>{project.name}</h2>
    <p className={styles.meta}>{[project.award, project.period].filter(Boolean).join(" · ")}</p>
    {project.demo && onPlay && <button type="button" className={styles.poster} onClick={onPlay} aria-label={`Play the ${project.name} demo`}>
      <Image src={project.demo.poster} alt="" width={960} height={540} sizes="(min-width: 1000px) 30vw, 90vw" />
      <span className={styles.play}><span aria-hidden="true">▶</span> Watch demo</span>
    </button>}
    <p>{project.blurb}</p>
    {project.points.length > 0 && <ul className={styles.points}>{project.points.map((point) => <li key={point}>{point}</li>)}</ul>}
    <p className={styles.meta}>{project.stack.join(" · ")}</p>
    {links.length > 0 && <p className={styles.links}>{links.map((link) => <a key={link.label} href={link.href} target="_blank" rel="noreferrer">{link.label} ↗</a>)}</p>}
  </>;
}

// Finder list view: click selects, Space previews, double-click or Command-O opens on the desktop.
export function ProjectArchive({ onPreview, onOpen }: { onPreview: (slug: string) => void; onOpen: (slug: string) => void }) {
  const [selected, setSelected] = useState(projects[0].slug);
  const list = useRef<HTMLDivElement>(null);
  const touch = useRef(false);

  function select(index: number) {
    const project = projects[(index + projects.length) % projects.length];
    setSelected(project.slug);
    list.current?.querySelector<HTMLElement>(`[data-slug="${project.slug}"]`)?.focus();
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    const index = projects.findIndex((project) => project.slug === selected);
    if (event.key === "ArrowDown" && event.metaKey) onOpen(selected);
    else if (event.key === "ArrowDown") select(index + 1);
    else if (event.key === "ArrowUp") select(index - 1);
    else if (event.key === " ") onPreview(selected);
    else if (event.key === "Enter" || (event.metaKey && event.key.toLowerCase() === "o")) onOpen(selected);
    else return;
    event.preventDefault();
  }

  return <div className={styles.archive}>
    <div className={styles.columns} aria-hidden="true"><span>Name</span><span>Date</span><span>Kind</span></div>
    <div ref={list} role="listbox" aria-label="Archived projects" className={styles.rows} onKeyDown={keyboard}>
      {projects.map((project) => <div key={project.slug} role="option" data-slug={project.slug} aria-selected={selected === project.slug} tabIndex={selected === project.slug ? 0 : -1} data-autofocus={selected === project.slug || undefined}
        className={styles.row} onFocus={() => setSelected(project.slug)}
        onPointerDown={(event) => { touch.current = event.pointerType !== "mouse"; }}
        onClick={(event) => {
          event.currentTarget.focus();
          if (touch.current) onPreview(project.slug);
        }} onDoubleClick={() => onOpen(project.slug)}>
        <span className={styles.name}><span className={project.demo ? styles.movieIcon : styles.noteIcon} aria-hidden="true" />{project.name}</span>
        <span>{project.period}</span>
        <span>{project.demo ? "Movie" : "Note"}</span>
      </div>)}
    </div>
    <p className={styles.status}>{projects.length} items · Select one and press Space to Quick Look</p>
  </div>;
}

export function QuickLook({ slug, onClose, onOpen }: { slug: string | null; onClose: () => void; onOpen: (slug: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const backdrop = useDialogBackdrop(() => dialog.current?.close());
  const project = projects.find((item) => item.slug === slug);

  useEffect(() => {
    if (project && !dialog.current?.open) dialog.current?.showModal();
  }, [project]);

  return <dialog ref={dialog} {...backdrop} className={styles.quickLook} aria-label={project ? `Quick Look: ${project.name}` : "Quick Look"} onClose={onClose}
    onKeyDown={(event) => {
      if (event.key !== " " || (event.target as HTMLElement).closest("a")) return;
      event.preventDefault();
      dialog.current?.close();
    }}>
    {project && <>
      <header className={styles.quickLookBar}>
        <button type="button" className={styles.quickLookClose} aria-label="Close Quick Look" onClick={() => dialog.current?.close()}><span aria-hidden="true">×</span></button>
        <h2>{project.name}{project.demo ? " Demo" : ""}</h2>
        <button type="button" className={styles.openButton} onClick={() => { dialog.current?.close(); onOpen(project.slug); }}>Open on Desktop</button>
      </header>
      {project.demo
        ? <div className={styles.video}><iframe src={`https://www.youtube-nocookie.com/embed/${project.demo.youtube}?autoplay=1&rel=0`} title={`${project.name} demo video`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen /></div>
        : <div className={styles.document}><ProjectDetails project={project} /></div>}
    </>}
  </dialog>;
}
