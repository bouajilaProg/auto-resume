#import "../config.typ": *

#let experience(
  title: "",
  titleRole: "",
  summary: none,
  highlights: (),
  location: none,
  date: none,
  linkUrl: none,
  tags: ()
) = {
  if classic {
    let details = (location, date).filter(value => value != none and value != "")
      .map(value => text(size: size-tiny, value))
    if linkUrl != none and linkUrl != "" {
      let display = linkUrl.replace("https://", "").replace("http://", "")
      details.push(text(size: size-tiny, fill: primary-color, link(linkUrl)[#display]))
    }
    pad(left: 9pt)[
      #set block(spacing: 6pt * density)
      #grid(columns: (1fr, auto), column-gutter: 9pt, align: (top + left, top + right),
        [#text(weight: 700, title)#if titleRole != "" { h(5pt) + titleRole }
          #if summary != none and summary != "" { linebreak() + summary }],
        stack(dir: ttb, spacing: 1pt, ..details))
      #if highlights != () and highlights != none and highlights != "" {
        let items = if type(highlights) == str { (highlights,) } else { highlights }
        list(..items, tight: true, spacing: 0.65em * density, indent: 0em, body-indent: 0.4em)
      }
      #if tags != () and tags != none and tags != "" {
        block(above: 4pt * density, below: 0pt, text(size: size-tiny, fill: primary-color,
          if type(tags) == str { tags } else { tags.join(" • ") }))
      }
    ]
    return
  }
  let metadata = (date, location).filter(value => value != none and value != "")
  let heading = [
    #if title != "" { text(weight: 700)[#title] }
    #if title != "" and titleRole != "" { [ #h(2pt)·#h(2pt) ] }
    #if titleRole != "" { text(fill: text-medium)[#titleRole] }
  ]

  block(width: 100%, sticky: true, below: 3pt * density)[
    #if metadata.len() == 0 {
      heading
    } else {
      grid(
        columns: (1fr, 29%),
        column-gutter: 9pt,
        align: (top + left, top + right),
        heading,
        stack(dir: ttb, spacing: 1pt, ..metadata.map(value => text(size: size-tiny, fill: text-light, value))),
      )
    }
  ]

  if summary != none and summary != "" {
    block(width: 100%, below: 3pt * density)[#summary]
  }

  if highlights != () and highlights != none and highlights != "" {
    let items = if type(highlights) == str { (highlights,) } else { highlights }
    list(..items, tight: true, indent: 0.85em, body-indent: 0.45em)
  }

  let details = ()
  if tags != () and tags != none and tags != "" {
    details.push(if type(tags) == str { tags } else { tags.join(" · ") })
  }
  if linkUrl != none and linkUrl != "" {
    let display = linkUrl.replace("https://", "").replace("http://", "")
    details.push(link(linkUrl)[#display])
  }
  if details.len() > 0 {
    block(width: 100%)[#text(size: size-tiny, fill: primary-color, details.join([ · ]))]
  }
  v(item-spacing, weak: true)
}
