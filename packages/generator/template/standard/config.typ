#let classic = sys.inputs.at("theme", default: "standard") == "classic"
#let compact = sys.inputs.at("theme", default: "standard") == "compact"
#let scale = (small: 0.91, regular: 1.0, large: 1.12).at(sys.inputs.at("textSize", default: "regular"))
#let density = (tight: 0.8, regular: 1.0, relaxed: 1.25).at(sys.inputs.at("spacing", default: "regular"))

#let primary-color = if classic { rgb("#3078a7") } else if compact { rgb("#253858") } else { rgb("#20466d") }
#let text-dark = rgb("#172333")
#let text-medium = rgb("#435264")
#let text-light = rgb("#536173")
#let rule-color = rgb("#c6d1dc")
#let font-body = if classic { "Libertinus Serif" } else { "Inter" }

#let size-name = (if classic or compact { 22pt } else { 27pt }) * scale
#let size-section-title = (if classic { 9pt } else { 10pt }) * scale
#let size-body = (if classic { 9pt } else { 10pt }) * scale
#let size-subtext = 9pt * scale
#let size-tiny = (if classic { 8pt } else { 8.5pt }) * scale

#let section-spacing = (if compact { 5pt } else { 8pt }) * density
#let item-spacing = (if compact { 2pt } else { 4pt }) * density
#let padding = 0pt
#let page-margins = if classic { (x: 2.5cm, y: 2.5cm) } else if compact { (x: 1.25cm, y: 1.15cm) } else { (x: 1.55cm, y: 1.35cm) }
