
#import "../config.typ": *

#let one_liner(items) = {
  // Ensure 'items' is always a list/array
  let items_list = if type(items) == array { items } else { (items,) }
  

  pad(left: if classic { 9pt } else { padding })[
    #stack(
      dir: ttb, 
      spacing: if classic { 4.5pt } else { item-spacing }, 
      ..items_list.map(it => {
        if type(it) == dictionary {
          grid(
            columns: (1fr, auto),
            align: (bottom + left, bottom + right),
            [#it.at("text", default: "")],
            [#it.at("date", default: "")]
          )
        } else {
          [#it]
        }
      })
    )
  ]
}
