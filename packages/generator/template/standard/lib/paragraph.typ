#import "../config.typ": *

#let paragraph(content) = {
  if classic { return pad(left: 9pt, content) }
  block(width: 100%)[#text(size: size-body, fill: text-dark)[#content]]
}
