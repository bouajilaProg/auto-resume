import { typstEscape } from "../../utils/escape.js";

export function Profile(userSummary: string): string {
  return `
  #v(if classic { 0pt } else { 0.4em })
  #paragraph("${typstEscape(userSummary).trim()}")
#v(if classic { 0pt } else { 0.6em })
`;
}

