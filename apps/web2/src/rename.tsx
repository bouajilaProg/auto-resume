import { useEffect, useRef, useState } from "react";
import Button from "@atlaskit/button/default/button";
import Textfield from "@atlaskit/textfield";
import type { ResumeDocument } from "@autoresume/domain/resumeRepository";
import { Dialog, PropertyField } from "./ui";

export function renameResume(doc: ResumeDocument, title: string): ResumeDocument {
  return { ...doc, title, content: { ...doc.content, name: title } };
}

export function NameForm({ title, apply, close, kind = "resume", creating = false }: {
  title: string; apply: (title: string) => void; close: () => void; kind?: "resume" | "version"; creating?: boolean;
}) {
  const [value, setValue] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // The version actions menu restores focus as it closes.
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  return <form onSubmit={event => {
    event.preventDefault();
    const next = value.trim();
    if (next && next.length <= 200) { apply(next); close(); }
  }}>
    <PropertyField label={kind === "version" ? "Version name" : "Resume name"} name="title">{props =>
      <Textfield {...props} ref={input} value={value} isRequired maxLength={200} onFocus={event => event.currentTarget.select()}
        onChange={event => setValue(event.currentTarget.value)} />
    }</PropertyField>
    <div className="dialog-actions">
      <Button type="submit" appearance="primary" isDisabled={!value.trim()}>{creating ? "Create version" : "Rename"}</Button>
      <Button onClick={close}>Cancel</Button>
    </div>
  </form>;
}

export function RenameDialog(props: { title: string; apply: (title: string) => void; close: () => void }) {
  return <Dialog title="Rename resume" close={props.close}><NameForm {...props} /></Dialog>;
}
