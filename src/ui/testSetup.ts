import { overwriteGetLocale } from "../paraglide/runtime.js"
import "./styles/app.css"

// The URL decides the language, and here the URL belongs to Vitest.
overwriteGetLocale(() => "pt-BR")

// Space around the component, as on every screen. Without it, axe cannot judge a text that touches
// the top of the page, and a field as wide as the window would not leave the screen. It is not a
// class because Vitest's own `padding: 0` wins over Tailwind.
document.body.style.padding = "24px"
