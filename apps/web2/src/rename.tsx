import { useEffect, useRef, useState } from "react";
import Button from "@atlaskit/button/new";
import Textfield from "@atlaskit/textfield";
import type { ResumeDocument } from "@autoresume/domain/resumeRepository";

export function renameResume(doc: ResumeDocument, title: string): ResumeDocument {
  return { ...doc, title, content: { ...doc.content, name: title } };
}

export function RenameDialog({ title, apply, close }: {
  title: string; apply: (title: string) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(title);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.querySelector("input")?.select();
  }, []);
  return <dialog ref={dialog} onClose={close} aria-labelledby="rename-title">
    <h2 id="rename-title">Rename resume</h2>
    <form onSubmit={event => {
      event.preventDefault();
      const next = value.trim();
      if (next && next.length <= 200) { apply(next); dialog.current?.close(); }
    }}>
      <label className="field" htmlFor="rename-input"><span>Resume name</span>
        <Textfield id="rename-input" value={value} isRequired maxLength={200}
          onChange={event => setValue(event.currentTarget.value)} />
      </label>
      <div className="dialog-actions">
        <Button type="submit" appearance="primary" isDisabled={!value.trim()}>Rename</Button>
        <Button onClick={() => dialog.current?.close()}>Cancel</Button>
      </div>
    </form>
  </dialog>;
}
