#import "../config.typ": *

#import "../../commun/icons/icons.typ": icon

#let header(name, contacts, location: "") = {
  let contact-label(contact) = {
    if "link" in contact and contact.link != none {
      link(contact.link)[#contact.text]
    } else {
      contact.text
    }
  }
  let details = ()
  if location != "" {
    details.push(location)
  }
  details += contacts.filter(contact => contact != none).map(contact-label)

  if classic {
    block(width: 100%, breakable: false)[
      #align(center)[#text(size: size-name, weight: 700, fill: primary-color)[#name]]
      #v(13pt, weak: true)
      #let contact-row(items) = text(size: size-tiny, fill: primary-color, items.map(contact =>
        box[#icon(contact.type)#h(3pt)#if contact.type == "website" and "link" in contact {
          link(contact.link)[#contact.link.replace(regex("^https?://"), "")]
        } else { contact-label(contact) }]
      ).join([ #h(2pt)|#h(2pt) ]))
      #if contacts.len() > 0 {
        align(center, layout(size => {
          let row = contact-row(contacts)
          let dimensions = measure(row, width: 2000pt)
          let width = dimensions.width + 1pt
          let ratio = if width > size.width { size.width / width } else { 1 }
          box(width: width * ratio, height: dimensions.height * ratio,
            std.scale(x: ratio * 100%, y: ratio * 100%, origin: top + left, box(width: width, row)))
        }))
      }
    ]
    return
  }
  block(width: 100%, breakable: false, below: 4pt * density)[
    #text(size: size-name, weight: 700, fill: text-dark)[#name]
    #if details.len() > 0 {
      v(4pt * density, weak: true)
      text(size: size-subtext, fill: text-medium, details.join([ #h(3pt)·#h(3pt) ]))
    }
    #v(7pt * density, weak: true)
    #line(length: 100%, stroke: 1.3pt + primary-color)
  ]
}
