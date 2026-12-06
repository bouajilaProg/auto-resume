import { useState } from "react";
import Button from "@atlaskit/button/default/button";
import Textfield from "@atlaskit/textfield";
import type { ResumeDocument } from "@autoresume/domain/resumeRepository";
import { Dialog, PropertyField } from "./ui";

export function renameResume(doc: ResumeDocument, title: string): ResumeDocument {
  return { ...doc, title, content: { ...doc.content, name: title } };
}

export function RenameDialog({ title, apply, close }: {
  title: string; apply: (title: string) => void; close: () => void;
}) {
  const [value, setValue] = useState(title);
  return <Dialog title="Rename resume" close={close}>
    <form onSubmit={event => {
      event.preventDefault();
      const next = value.trim();
      if (next && next.length <= 200) { apply(next); close(); }
    }}>
      <PropertyField label="Resume name" name="title">{props =>
        <Textfield {...props} value={value} isRequired maxLength={200} autoFocus onFocus={event => event.currentTarget.select()}
          onChange={event => setValue(event.currentTarget.value)} />
      }</PropertyField>
      <div className="dialog-actions">
        <Button type="submit" appearance="primary" isDisabled={!value.trim()}>Rename</Button>
        <Button onClick={close}>Cancel</Button>
      </div>
    </form>
  </Dialog>;
}
