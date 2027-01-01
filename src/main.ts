import { mount } from 'svelte'
import './style.css'
import App from './App.svelte'
import { registerServiceWorker } from './pwa/install.svelte'

mount(App, { target: document.getElementById('app')! })
registerServiceWorker()
