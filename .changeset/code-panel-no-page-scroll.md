---
"@shivumat/viz-react": patch
---

CodePanel keeps the current line in view by scrolling only its own box. It used `scrollIntoView`, which also scrolled the page, so on a phone the page jumped down to the code panel on load and on every step.
