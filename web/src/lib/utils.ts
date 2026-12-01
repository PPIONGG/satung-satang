import { createCn } from "cn/config"
import { themeTokenNames } from "./theme-tokens"

const asScale = (names: readonly string[]) => [...names]

export const cn = createCn({
  extend: {
    theme: {
      text: asScale(themeTokenNames.text),
      shadow: asScale(themeTokenNames.shadow),
      spacing: asScale(themeTokenNames.spacing),
      container: asScale(themeTokenNames.container),
      font: asScale(themeTokenNames.font),
      radius: asScale(themeTokenNames.radius),
    },
  },
})
