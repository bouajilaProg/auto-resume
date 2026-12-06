export function Base() {
  return `

#import "/template/standard/lib.typ": *


#set page(paper: sys.inputs.at("paper", default: if classic { "a4" } else { "us-letter" }), margin: page-margins)
#set par(leading: 0.65em * density, spacing: 1.2em * density) if density != 1.0
#set text(font: font-body, size: size-body, fill: text-dark)
`
}
