// Main UI only applies dark mode once the app has loaded, so mark the page dark before the first paint.
// Same order as useUIOptionsStore: stored setting, then the app's preference, then the system setting.
// This is a separate file because the Content-Security-Policy blocks inline scripts.
try {
  var storedDarkMode = localStorage.getItem('openhab.ui:theme.dark')
  var dark = storedDarkMode === 'dark'
  if (storedDarkMode !== 'dark' && storedDarkMode !== 'light') {
    dark =
      window.OHApp && typeof window.OHApp.preferDarkMode === 'function'
        ? window.OHApp.preferDarkMode() === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches
  }
  if (dark) document.documentElement.classList.add('dark')
} catch (e) {}
