export let en = false;
export function setLocale(code) {
  en = code === "en";
  document.documentElement.lang = en ? "en" : "fr";
  try {
    localStorage.setItem("subctrl-locale", document.documentElement.lang);
  } catch {}
}
try {
  setLocale(localStorage.getItem("subctrl-locale"));
} catch {}
export const tr = (fr, english) => (en ? english : fr);
