<script lang="ts">
  import { installation } from '../pwa/install.svelte'
  import { t } from '../state/i18n.svelte'

  const SOURCE = 'https://github.com/Sadtheory/schlagkraft'
  const BASE = import.meta.env.BASE_URL
</script>

<footer>
  <details>
    <summary>{t('Datenschutz', 'Privacy')}</summary>
    <p>{t('Schlagkraft hat kein Konto, keine Cookies, keine Werbung und zählt keine Besucher. Deine Partien, die Auswertung und dein Übungsstand bleiben in deinem Browser. Stockfish rechnet auf deinem Gerät. Willst du alles löschen, lösche in deinem Browser die Daten dieser Seite. Die Seite selbst und Stockfish speichert der Browser auch, damit sie ohne Internet starten.', 'Schlagkraft has no account, no cookies, no ads and counts no visitors. Your games, the evaluation and your training progress stay in your browser. Stockfish runs on your device. To delete everything, delete the data of this page in your browser. The browser also stores the page itself and Stockfish, so that they start without the internet.')}</p>
    <p>{t('Wenn du Partien lädst, fragt dein Browser direkt bei Lichess oder Chess.com nach. Dabei sieht der Anbieter deine IP-Adresse und den gesuchten Benutzernamen oder die Studie. Für private Studien meldest du dich bei Lichess an. Schlagkraft darf dann nur Studien lesen, speichert den Zugriff nicht und gibt ihn nach dem Laden zurück. Für Konten, die du schon geladen hast, passiert das auch beim Öffnen der Seite. Du kannst es unter „Partien holen“ abschalten.', 'When you load games, your browser asks Lichess or Chess.com directly. The provider then sees your IP address and the username or study you look for. For private studies you log in on Lichess. Schlagkraft may then only read studies, does not store the access and gives it back after loading. For accounts you have loaded before this also happens when you open the page. You can turn it off under “Get your games”.')}</p>
    <p>
      {t('Die Seite liegt bei GitHub Pages. GitHub speichert beim Aufruf deine IP-Adresse aus Sicherheitsgründen.', 'The page is hosted by GitHub Pages. GitHub logs your IP address for security when you visit it.')}
      <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noreferrer">{t('Datenschutzerklärung von GitHub', 'Privacy statement of GitHub')}</a>
    </p>
  </details>
  {#if installation.possible}<p><button type="button" onclick={() => installation.install()}>{t('Als App installieren', 'Install as an app')}</button></p>{/if}
  <p class="note">
    <a href={SOURCE} target="_blank" rel="noreferrer">{t('Quelltext', 'Source code')}</a> (GPL 3) ·
    <a href="{SOURCE}/issues" target="_blank" rel="noreferrer">{t('Fehler melden', 'Report a problem')}</a> ·
    <a href="{BASE}engine/README.md" target="_blank">Stockfish</a> ·
    <a href="{BASE}licenses.md" target="_blank">{t('Lizenzen', 'Licences')}</a> ·
    <a href="{BASE}cbvault-license.txt" target="_blank">{t('ChessBase-Import', 'ChessBase import')}</a> ·
    {t('Figuren von', 'Pieces by')} <a href="https://en.wikipedia.org/wiki/User:Cburnett" target="_blank" rel="noreferrer">Colin M.L. Burnett</a> (GPL) ·
    {t('Vergleichswerte aus', 'Rates of others from')} <a href="https://database.lichess.org/" target="_blank" rel="noreferrer">{t('Partien auf Lichess', 'games on Lichess')}</a> (CC BY-SA 4.0)
  </p>
  <p class="note">{t('Ein privates Projekt, das nicht zu Lichess, Chess.com oder ChessBase gehört.', 'A private project that does not belong to Lichess, Chess.com or ChessBase.')}</p>
</footer>

<style>
  footer { max-width: 77.5rem; margin: 0 auto; padding: 1.2rem 1.2rem 3rem; border-top: 1px solid var(--border); font-size: 0.95rem; }
  summary { cursor: pointer; }
  a { color: var(--accent); }
</style>
