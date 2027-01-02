import { mount } from 'svelte'
import './style.css'
import App from './App.svelte'
import { registerServiceWorker } from './pwa/install.svelte'

const target = document.getElementById('app')!
if (window.top === window.self) {
  mount(App, { target })
  registerServiceWorker()
} else {
  // Other sites must not put the page in a frame and catch clicks with it. GitHub Pages cannot
  // forbid that with a header, so inside a frame there is only a link to the page itself.
  const link = document.createElement('a')
  link.href = location.href
  link.target = '_blank'
  link.rel = 'noreferrer'
  link.textContent = 'Schlagkraft'
  target.append(link)
}
