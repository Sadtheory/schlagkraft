// Applies the stored colours before the page is drawn. The choice itself is in src/state/theme.svelte.ts.
try {
  const theme = JSON.parse(localStorage.getItem('schachplan-theme'))
  if (theme) document.documentElement.dataset.theme = theme
} catch {
  // without storage the default stays
}
