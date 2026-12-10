import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import Button from "@atlaskit/button/default/button";
import { DropdownItem, DropdownItemGroup } from "@atlaskit/dropdown-menu";
import { DropdownMenu } from "@atlaskit/dropdown-menu/dropdown-menu";
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle } from "@atlaskit/modal-dialog";
import Select from "@atlaskit/select";
import { Field, ErrorMessage } from "@atlaskit/form";
import { Stack } from "@atlaskit/primitives";

export function Dialog({ title, children, close, width = "small" }: {
  title: string; children: ReactNode; close: () => void; width?: "small" | "large";
}) {
  return <Modal onClose={close} width={width}><ModalHeader><ModalTitle>{title}</ModalTitle></ModalHeader>
    <ModalBody><div className="dialog-content">{children}</div></ModalBody></Modal>;
}

const Confirmation = createContext<(message: string) => Promise<boolean>>(async () => false);
export const useConfirmation = () => useContext(Confirmation);
export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<{ message: string; resolve: (value: boolean) => void }>();
  const finish = (value: boolean) => { request?.resolve(value); setRequest(undefined); };
  return <Confirmation.Provider value={message => new Promise(resolve => setRequest({ message, resolve }))}>
    {children}
    {request && <Modal onClose={() => finish(false)} width="small"><ModalHeader><ModalTitle>Confirm action</ModalTitle></ModalHeader>
      <ModalBody>{request.message}</ModalBody><ModalFooter>
        <Button autoFocus onClick={() => finish(false)}>Cancel</Button>
        <Button appearance="danger" onClick={() => finish(true)}>Confirm</Button>
      </ModalFooter></Modal>}
  </Confirmation.Provider>;
}

export function PropertyField({ label, error, children, name }: { label: string; error?: string; children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode; name: string }) {
  const id = useId();
  return <Field name={name} label={label} id={id}>
    {() => <Stack space="space.050">{children({ id, "aria-invalid": Boolean(error), "aria-describedby": error ? `${id}-error` : undefined })}
      {error && <div id={`${id}-error`}><ErrorMessage>{error}</ErrorMessage></div>}
    </Stack>}
  </Field>;
}

export function Choice({ id, value, options, onChange, ...props }: { id: string; value: string; options: readonly { value: string; label: string }[]; onChange: (value: string) => void; "aria-invalid"?: boolean; "aria-describedby"?: string }) {
  return <Select {...props} inputId={id} instanceId={id} options={options} value={options.find(option => option.value === value) ?? null}
    isSearchable={false} onChange={option => { if (option) onChange(option.value); }} />;
}

type Action = { label: string; run: () => void; destructive?: boolean };
/** One action source for mouse, context-menu key/Shift+F10, without a visible trigger. */
export function ActionMenu({ label, actions, children, className = "" }: { label: string; actions: Action[]; children?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState({ x: 0, y: 0 });
  const scope = useRef<HTMLDivElement>(null);
  const owner = useRef<HTMLElement>(null);
  const context = (event: SyntheticEvent, point?: { x: number; y: number }) => {
    event.preventDefault();
    event.stopPropagation();
    owner.current = scope.current?.querySelector<HTMLElement>("button, a") ?? null;
    const bounds = owner.current?.getBoundingClientRect() ?? event.currentTarget.getBoundingClientRect();
    setAnchor(point ?? { x: bounds.left, y: bounds.bottom });
    setOpen(true);
  };
  useEffect(() => { if (!open) return; const close = () => setOpen(false); window.addEventListener("blur", close); return () => window.removeEventListener("blur", close); }, [open]);
  if (!actions.length) return <>{children}</>;
  return <div ref={scope} className={`action-scope ${className}`} onContextMenu={event => {
    context(event, event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined);
  }} onKeyDown={event => {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) context(event);
  }}>{children}<DropdownMenu<HTMLElement> isOpen={open} spacing="compact" placement="bottom-start"
    onOpenChange={({ isOpen, event }) => {
      setOpen(isOpen);
      if (!isOpen && event instanceof KeyboardEvent) owner.current?.focus();
    }}
    trigger={({ triggerRef }) => <span className="context-anchor" aria-hidden="true" style={{ left: anchor.x, top: anchor.y }} ref={element => {
      if (typeof triggerRef === "function") triggerRef(element);
      else if (triggerRef) triggerRef.current = element;
    }} />}>
    <DropdownItemGroup aria-label={label}>{actions.map(action => <DropdownItem key={action.label} appearance={action.destructive ? "danger" : undefined} onClick={() => {
      setOpen(false);
      owner.current?.focus();
      action.run();
    }}>{action.label}</DropdownItem>)}</DropdownItemGroup>
  </DropdownMenu></div>;
}
