import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { he } from "./he";

export const LANGUAGE = "he";

await i18n.use(initReactI18next).init({
  resources: { [LANGUAGE]: { he } },
  lng: LANGUAGE,
  fallbackLng: LANGUAGE,
  ns: ["he"],
  defaultNS: "he",
  interpolation: { escapeValue: false },
});

export default i18n;
