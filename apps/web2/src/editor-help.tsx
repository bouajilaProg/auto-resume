import { useState } from "react";
import Button from "@atlaskit/button/default/button";
import IconButton from "@atlaskit/button/icon/button";
import Code from "@atlaskit/icon/core/angle-brackets";
import Download from "@atlaskit/icon/core/download";
import Edit from "@atlaskit/icon/core/edit";
import Email from "@atlaskit/icon/core/email";
import Globe from "@atlaskit/icon/core/globe";
import QuestionCircle from "@atlaskit/icon/core/question-circle";
import Upload from "@atlaskit/icon/core/upload";
import Tabs, { Tab, TabList, TabPanel } from "@atlaskit/tabs";
import { Dialog } from "./ui";

export function EditorHelp({ focusOnDoubleClick }: { focusOnDoubleClick: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <IconButton appearance="subtle" label="Help" icon={QuestionCircle} aria-haspopup="dialog" onClick={() => setOpen(true)} />
    {open && <Dialog title="Editor help" close={close}>
      <Tabs id="editor-help">
        <TabList><Tab>Help</Tab><Tab>About</Tab></TabList>
        <TabPanel>
          <div className="help-guides">
            <article>
              <h3><Edit label="" /> Double-click to edit</h3>
              <p>Double-click editable text in the PDF to focus its matching field in Details.</p>
              {!focusOnDoubleClick && <p>To enable double-click, turn on <strong>Focus fields on double-click</strong> in Settings.</p>}
            </article>
            <article>
              <h3><Download label="" /> Download a PDF</h3>
              <p>Click <strong>Download PDF</strong> in the top-right toolbar.</p>
            </article>
            <article>
              <h3><Upload label="" /> Import JSON</h3>
              <p>Open the <strong>AutoResume</strong> menu at the top left, choose <strong>Import JSON</strong>, then select a JSON file exported from AutoResume.</p>
            </article>
          </div>
        </TabPanel>
        <TabPanel>
          <div className="help-about">
            <div>
              <h3>AutoResume</h3>
              <p>A resume editor with a live PDF preview.</p>
            </div>
            <div>
              <h3>Made by Bouajila</h3>
              <a href="https://bouajila.com" target="_blank" rel="noopener noreferrer">
                <Globe label="" /> bouajila.com
              </a>
            </div>
            <div>
              <h3>Project and contact</h3>
              <ul>
                <li><a href="https://github.com/bouajilaProg/auto-resume" target="_blank" rel="noopener noreferrer">
                  <Code label="" /> GitHub
                </a></li>
                <li><a href="mailto:me@bouajila.com"><Email label="" /> Email me</a></li>
              </ul>
            </div>
          </div>
        </TabPanel>
      </Tabs>
      <div className="help-done"><Button onClick={close}>Done</Button></div>
    </Dialog>}
  </>;
}
