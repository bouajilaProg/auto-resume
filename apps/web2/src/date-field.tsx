import { useState } from "react";
import { Checkbox } from "@atlaskit/checkbox";
import Textfield from "@atlaskit/textfield";
import { Choice, PropertyField } from "./ui";

const months = [
  ["January", "Jan", "janvier", "janv"],
  ["February", "Feb", "février", "févr", "fév"],
  ["March", "Mar", "mars"],
  ["April", "Apr", "avril", "avr"],
  ["May", "May", "mai"],
  ["June", "Jun", "juin"],
  ["July", "Jul", "juillet", "juil"],
  ["August", "Aug", "août"],
  ["September", "Sep", "septembre", "sept"],
  ["October", "Oct", "octobre"],
  ["November", "Nov", "novembre"],
  ["December", "Dec", "décembre", "déc"],
];
const options = [{ value: "", label: "No month" }, ...months.map(([label], index) => ({ value: String(index + 1), label }))];
const normalize = (value: string) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\.$/, "");

function dateParts(value: string) {
  const date = value.trim();
  if (!date || /^\d{1,4}$/.test(date)) return { month: "", year: date };
  const iso = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/.exec(date);
  if (iso) return { month: String(Number(iso[2])), year: iso[1] };
  const named = /^(\S+)\s+(\d{1,4})$/.exec(date);
  if (named) {
    const month = months.findIndex(names => names.some(name => normalize(name) === normalize(named[1])));
    if (month >= 0) return { month: String(month + 1), year: named[2] };
  }
  return null;
}

export function DateField({ field, label, value, error, blankIsOngoing, onChange }: {
  field: string;
  label: string;
  value: string;
  error?: string;
  blankIsOngoing?: boolean;
  onChange: (value: string) => void;
}) {
  const [pending, setPending] = useState<{ value: string; month: string; year: string }>();
  const [previousEnd, setPreviousEnd] = useState<string>();
  const [editingEnd, setEditingEnd] = useState<string>();
  const savedAsOngoing = /^present$/i.test(value.trim()) || (blankIsOngoing && !value);
  const ongoing = field === "endDate" && savedAsOngoing && editingEnd !== value;
  const parts = dateParts(value);
  const { month, year } = (pending?.value === value ? pending : parts) ?? { month: "", year: "" };

  const change = (nextMonth: string, nextYear: string) => {
    if (nextYear.length !== 4) {
      setPending({ value, month: nextMonth, year: nextYear });
      return;
    }
    setPending(undefined);
    setEditingEnd(undefined);
    onChange(nextMonth ? `${months[Number(nextMonth) - 1][1]} ${nextYear}` : nextYear);
  };

  return <fieldset className="item-field date-field" data-resume-field={field}>
    <legend>{label}</legend>
    {!ongoing && <>
      <div className="date-inputs">
        <PropertyField name={`${field}-month`} label="Month">{props =>
          <Choice {...props} value={month} options={options} onChange={next => change(next, year)} />
        }</PropertyField>
        <PropertyField name={`${field}-year`} label="Year" error={error}>{props =>
          <Textfield {...props} value={year} inputMode="numeric" maxLength={4} placeholder="YYYY" isInvalid={Boolean(error)}
            onChange={event => change(month, event.currentTarget.value.replace(/\D/g, ""))} />
        }</PropertyField>
      </div>
      {!parts && !savedAsOngoing && <p className="date-saved-value">Saved date: {value}</p>}
    </>}
    {field === "endDate" && <Checkbox label="Ongoing" isChecked={Boolean(ongoing)} onChange={event => {
      setPending(undefined);
      if (event.currentTarget.checked) {
        setEditingEnd(undefined);
        if (!savedAsOngoing) {
          setPreviousEnd(value);
          onChange("Present");
        }
      } else {
        if (previousEnd) onChange(previousEnd);
        else setEditingEnd(value);
        setPreviousEnd(undefined);
      }
    }} />}
  </fieldset>;
}
