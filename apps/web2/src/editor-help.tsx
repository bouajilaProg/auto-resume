import { useState } from "react";
import Button from "@atlaskit/button/default/button";
import IconButton from "@atlaskit/button/icon/button";
import QuestionCircle from "@atlaskit/icon/core/question-circle";
import { Dialog } from "./ui";

export function EditorHelp({ focusOnDoubleClick }: { focusOnDoubleClick: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <IconButton appearance="subtle" label="Help" icon={QuestionCircle} aria-haspopup="dialog" onClick={() => setOpen(true)} />
    {open && <Dialog title="Editor help" width="large" close={close}>
      <div className="help-guides">
        <article>
          <h3>Edit from the PDF</h3>
          <p>Double-click editable text in the PDF to focus its matching field in Details. Click contact or project links in the editor to edit their values.</p>
          {!focusOnDoubleClick && <p>To enable double-click, turn on <strong>Focus fields on double-click</strong> in Settings.</p>}
          <img src="/help/edit-from-pdf.png" width={2240} height={880} alt="The sample PDF beside the focused Job title field in Details" />
          <a href="/help/edit-from-pdf.png" target="_blank" rel="noopener noreferrer">Open full-size editor screenshot</a>
        </article>
        <article>
          <h3>Reorder your resume</h3>
          <p>Hover over a row in Content to reveal its drag handle. Drag sections to change their order, or drag entries within their section.</p>
          <img src="/help/reorder.png" width={510} height={628} alt="The Content outline with a drag handle beside Design library" />
        </article>
        <article>
          <h3>Edit highlights</h3>
          <p>Use <strong>Add highlight</strong> to start a bullet. Paste several lines into a highlight field to create separate bullets, and use the arrows to reorder them.</p>
          <img src="/help/highlights.png" width={640} height={616} alt="The Details panel showing two highlight fields and the Add highlight button" />
        </article>
        <article>
          <h3>Export a PDF</h3>
          <p>Click <strong>Download PDF</strong> in the toolbar. Contact and project links are clickable in the downloaded file.</p>
          <img src="/help/download.png" width={702} height={112} alt="The editor toolbar with the Download PDF button" />
        </article>
      </div>
      <div className="help-contact">
        <h3>Contact</h3>
        <a href="https://github.com/bouajilaProg/auto-resume" target="_blank" rel="noopener noreferrer">AutoResume on GitHub</a>
        <a href="mailto:me@bouajila.com">me@bouajila.com</a>
      </div>
      <div className="help-done"><Button onClick={close}>Done</Button></div>
    </Dialog>}
  </>;
}
