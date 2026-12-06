import { Contact } from "../../../types/personalInfo.type.js";
import { typstEscape } from "../../utils/escape.js";

function Header(Name: string, contacts: Contact[], location?: string): string {
  const place = location?.trim() ? `, location: "${typstEscape(location.trim())}"` : "";
  if (contacts.length === 0) {
    return `#header("${typstEscape(Name)}", ()${place})`;
  }

  const FormatedContacts = contacts.map(contact => {
    const type = contact.type.toLowerCase();
    if (type === "website") {
      const url = new URL(
        /^https?:\/\//i.test(contact.value) ? contact.value : `https://${contact.value}`
      );
      return `(type: "website", text: "${typstEscape(url.host)}", link: "${typstEscape(url.href)}")`;
    }
    if (type === "github" || type === "linkedin") {
      const value = contact.value.trim();
      const domain = type === "github" ? "github.com" : "linkedin.com";
      const profilePath = type === "github" ? "" : "in/";
      const withoutWww = value.replace(/^www\./i, "");
      const link = /^https?:\/\//i.test(value)
        ? value
        : withoutWww.toLowerCase().startsWith(`${domain}/`)
          ? `https://${value}`
          : `https://${domain}/${profilePath}${value.replace(/^@/, "")}`;
      return `(type: "${type}", text: "${typstEscape(contact.value)}", link: "${typstEscape(link)}")`;
    }
    return `(type: "${typstEscape(type)}", text: "${typstEscape(contact.value)}")`;
  });

  const res = `#header(
  "${typstEscape(Name)}",
  (
    ${FormatedContacts.join(",\n    ")}
  )${place}
)`;

  return res;
}

export { Header };
