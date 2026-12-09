import { useId, useLayoutEffect, useRef } from "react";
import Button from "@atlaskit/button/default/button";
import IconButton from "@atlaskit/button/icon/button";
import ChevronDown from "@atlaskit/icon/core/chevron-down";
import ChevronUp from "@atlaskit/icon/core/chevron-up";
import Cross from "@atlaskit/icon/core/cross";
import Plus from "@atlaskit/icon/core/add";
import TextArea from "@atlaskit/textarea";
import { ErrorMessage } from "@atlaskit/form";

export function HighlightsField({ value, error, onChange }: {
  value: string[];
  error?: string;
  onChange: (value: string[]) => void;
}) {
  const id = useId();
  const root = useRef<HTMLFieldSetElement>(null);
  const pendingFocus = useRef<number | "add" | null>(null);
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    if (target === "add") root.current?.querySelector<HTMLButtonElement>(".highlight-add button")?.focus();
    else root.current?.querySelectorAll("textarea")[target]?.focus();
  });
  const replace = (index: number, text: string) => onChange(value.map((item, i) => i === index ? text : item));
  const move = (index: number, offset: number) => {
    const next = [...value];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    pendingFocus.current = index + offset;
    onChange(next);
  };
  return <fieldset ref={root} className="item-field highlights-field" data-resume-field="highlights" aria-describedby={error ? `${id}-error` : undefined}>
    <legend>Highlights</legend>
    <p className="highlights-help" id={`${id}-help`}>Add a bullet for each achievement.</p>
    <ol className="highlight-list">
      {value.map((text, index) => <li key={index} className="highlight-row">
        <span className="highlight-bullet" aria-hidden="true">•</span>
        <TextArea value={text} minimumRows={2} resize="smart" isInvalid={Boolean(error)}
          aria-label={`Highlight ${index + 1}`} aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
          onChange={event => replace(index, event.target.value)}
          onPaste={event => {
            const pasted = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
            if (!pasted.includes("\n")) return;
            event.preventDefault();
            const input = event.currentTarget;
            const lines = (text.slice(0, input.selectionStart) + pasted + text.slice(input.selectionEnd))
              .split("\n").map(line => line.trim()).filter(Boolean);
            if (!lines.length) return;
            pendingFocus.current = index + lines.length - 1;
            onChange([...value.slice(0, index), ...lines, ...value.slice(index + 1)]);
          }} />
        <div className="highlight-actions">
          <IconButton icon={ChevronUp} label={`Move highlight ${index + 1} up`} appearance="subtle" isDisabled={index === 0} onClick={() => move(index, -1)} />
          <IconButton icon={ChevronDown} label={`Move highlight ${index + 1} down`} appearance="subtle" isDisabled={index === value.length - 1} onClick={() => move(index, 1)} />
          <IconButton icon={Cross} label={`Remove highlight ${index + 1}`} appearance="subtle" onClick={() => {
            pendingFocus.current = value.length === 1 ? "add" : Math.min(index, value.length - 2);
            onChange(value.filter((_, i) => i !== index));
          }} />
        </div>
      </li>)}
    </ol>
    <div className="highlight-add"><Button iconBefore={Plus} onClick={() => {
      pendingFocus.current = value.length;
      onChange([...value, ""]);
    }}>Add highlight</Button></div>
    {error && <div id={`${id}-error`}><ErrorMessage>{error}</ErrorMessage></div>}
  </fieldset>;
}
