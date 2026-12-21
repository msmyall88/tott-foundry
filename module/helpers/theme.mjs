/**
 * ToTT windows use one parchment palette. Foundry v13+ can give applications a dark theme
 * (it follows the browser's colour preference by default), which recolours core-styled
 * headings, labels and controls inside our parchment windows. Pin ToTT windows to the
 * light theme so every heading and control keeps the same colours whatever the user's
 * interface theme is.
 * @param {HTMLElement} element  The application's root element.
 */
export function applyTotTTheme(element) {
  if (!element) return;
  element.classList.remove("theme-dark");
  element.classList.add("themed", "theme-light");
}
