import { expect, it } from "vitest"
import { cssTimeToMs } from "./css-time"

it.each([
  [".3s", 300], // the token as the minified build ships it
  ["300ms", 300], // the token as the source writes it
  [" 0.3S ", 300], // whitespace from getPropertyValue, and units ignore case
  ["0s", 0],
  ["", null], // the token is missing
  ["300", null], // a bare number is not a CSS time
  ["-1s", null], // animate() throws on a negative duration
  ["var(--dur-swap)", null],
])("cssTimeToMs(%j) is %s", (value, ms) => {
  expect(cssTimeToMs(value)).toBe(ms)
})
