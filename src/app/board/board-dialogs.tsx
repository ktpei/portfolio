"use client";

import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { noteColors, noteStatuses, statusLabels, type BoardComment, type BoardNote } from "@/lib/board";
import { useDialogBackdrop } from "../use-dialog-backdrop";
import styles from "./board.module.css";

export type Mutate = (body: Record<string, unknown>) => Promise<void>;

function commentDate(iso: string) {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

export function Dialog({ title, onClose, children, sheet = false }: { title: string; onClose: () => void; children: ReactNode; sheet?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const backdrop = useDialogBackdrop(onClose);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Start in the first field, as a macOS sheet does, rather than on the close button.
    dialog?.querySelector<HTMLElement>("input:not([tabindex='-1']), textarea, select")?.focus();
    return () => dialog?.close();
  }, []);

  return <dialog ref={ref} {...backdrop} className={sheet ? `${styles.dialog} ${styles.commentSheet}` : styles.dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className={sheet ? styles.srOnly : styles.dialogHeader}>
      <h2 id={titleId}>{title}</h2>
      {!sheet && <button type="button" onClick={() => onClose()} aria-label="Close dialog">×</button>}
    </header>
    {children}
  </dialog>;
}

export function OwnerUnlock({ onUnlock }: { onUnlock: (key: string) => void }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/board/session", { headers: { Authorization: `Bearer ${key.trim()}` }, cache: "no-store" });
      if (!response.ok) throw new Error((await response.json()).error);
      onUnlock(key.trim());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn’t unlock the board.");
    } finally {
      setBusy(false);
    }
  }

  return <form className={styles.form} onSubmit={unlock}>
    <label>Owner key<input type="password" required autoComplete="current-password" value={key} onChange={(event) => setKey(event.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    <button type="submit" disabled={busy || !key.trim()}>Unlock board</button>
  </form>;
}

export function NoteEditor({ note, disabled, mutate, onDone }: { note?: BoardNote; disabled: boolean; mutate: Mutate; onDone: (removed: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function write(input: Record<string, unknown>, removed: boolean) {
    setBusy(true);
    setError("");
    try {
      await mutate(input);
      onDone(removed);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn’t update the sticky.");
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void write({ action: "save-note", note: {
      ...(note ? { id: note.id } : {}),
      title: form.get("title"), body: form.get("body"), color: form.get("color"), status: form.get("status"),
    } }, false);
  }

  return <form className={styles.form} onSubmit={save}>
    <label>Title<input name="title" defaultValue={note?.title} maxLength={120} required /></label>
    <label>Description<textarea name="body" defaultValue={note?.body} rows={5} maxLength={2000} /></label>
    <div className={styles.fields}>
      <label>Paper color<select name="color" defaultValue={note?.color ?? "yellow"}>{noteColors.map((color) => <option key={color} value={color}>{color[0].toUpperCase() + color.slice(1)}</option>)}</select></label>
      <label>Status<select name="status" defaultValue={note?.status ?? "idea"}>{noteStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className={styles.formActions}>
      <button type="submit" disabled={disabled || busy}>Save sticky</button>
      {note && !confirmDelete && <button type="button" disabled={disabled || busy} onClick={() => setConfirmDelete(true)}>Delete sticky</button>}
    </div>
    {note && confirmDelete && <div className={styles.form}>
      <p>Delete this sticky and its comments?</p>
      <div className={styles.formActions}>
        <button type="button" disabled={disabled || busy} onClick={() => void write({ action: "delete-note", id: note.id }, true)}>Confirm delete</button>
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
      </div>
    </div>}
  </form>;
}

export function Comments({ noteId, comments, canModerate, writable, mutate, onClose }: {
  noteId: string; comments: BoardComment[]; canModerate: boolean; writable: boolean; mutate: Mutate; onClose: () => void;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function write(input: Record<string, unknown>, success: () => void) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(input);
      success();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn’t update comments.");
    } finally {
      setBusy(false);
    }
  }

  function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void write({ action: "comment", noteId, name: form.get("name"), body, website: form.get("website") }, () => {
      setBody("");
      setNotice("Comment posted.");
    });
  }

  return <>
    {comments.length > 0 && <ol className={styles.comments}>{comments.map((comment) => <li key={comment.id}>
      <p><strong>{comment.name}</strong> <time className={styles.commentDate} dateTime={comment.createdAt}>{commentDate(comment.createdAt)}</time></p>
      <p>{comment.body}</p>
      {canModerate && <button type="button" aria-label={`Remove comment by ${comment.name}`} disabled={!writable || busy} onClick={() => void write({ action: "delete-comment", id: comment.id }, () => setNotice("Comment removed."))}>Remove</button>}
    </li>)}</ol>}
    <form className={styles.form} onSubmit={post}>
      <label>Name (optional)<input name="name" autoComplete="nickname" maxLength={60} /></label>
      <label>Public comment<textarea name="comment" value={body} onChange={(event) => setBody(event.target.value)} rows={3} maxLength={1000} required readOnly={busy} /></label>
      <label hidden>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      {!writable && <p>Posting is unavailable.</p>}
      {error && <p role="alert">{error}</p>}
      <p role="status" className={styles.commentStatus}>{notice}</p>
      <div className={styles.formActions}>
        <button type="button" onClick={onClose}>Close</button>
        <button type="submit" disabled={!writable || busy || !body.trim()}>{busy ? "Posting…" : "Post"}</button>
      </div>
    </form>
  </>;
}
