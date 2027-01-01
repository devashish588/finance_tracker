/** Runs before the app loads: browsers offer the install only once, and early. */
export const catchInstall =
  'addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.gallaInstall=e})'
