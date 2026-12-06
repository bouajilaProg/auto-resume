#import "../config.typ": *

#let section(title) = {
  if classic {
    v(8pt * density, weak: true)
    block(width: 100%, sticky: true, below: 5pt)[
      #grid(columns: (auto, 1fr), column-gutter: 2pt, align: bottom,
        text(size: size-section-title, fill: primary-color, weight: 700, upper(title)),
        line(length: 100%, stroke: 0.55pt + primary-color))
    ]
    return
  }
  v(section-spacing, weak: true)
  block(width: 100%, sticky: true, below: 4pt * density)[
    #text(fill: primary-color, weight: 700, size: size-section-title, tracking: 0.5pt, upper(title))
    #v(1.5pt, weak: true)
    #line(length: 100%, stroke: 0.55pt + rule-color)
  ]
}
