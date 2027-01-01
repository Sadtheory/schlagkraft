// Schlagkraft as an app: registers the service worker and offers the installation.
// Chrome, Edge and Android say when the page can be installed, only then there is a button. Safari has its own menu for it.

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<unknown>
}

class Installation {
  possible = $state(false)
  #prompt: InstallPrompt | null = null

  constructor() {
    if (typeof window === 'undefined') return
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault()
      this.#prompt = event as InstallPrompt
      this.possible = true
    })
    window.addEventListener('appinstalled', () => this.#end())
  }

  async install(): Promise<void> {
    await this.#prompt?.prompt()
    await this.#prompt?.userChoice
    this.#end()
  }

  #end(): void {
    this.#prompt = null
    this.possible = false
  }
}

export const installation = new Installation()

/** Only in the build, it would be in the way of the dev server */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  // Without it everything works, only not offline
  const register = () => void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register)
}
