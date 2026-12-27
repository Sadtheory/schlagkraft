<script lang="ts">
  import { CHOICES, MIN_GAMES, SLOTS, type OpeningAdvice, type PlayerType, type Slot, type StyleResult, type TraitResult } from '../analysis/style'
  import type { Trait } from '../analysis/traits'
  import { locale, t } from '../state/i18n.svelte'
  import { localName } from './opening-names'
  import { profile } from '../state/profile.svelte'

  const TYPES: Record<PlayerType, { name: () => string; text: () => string }> = {
    attacker: { name: () => t('Angreifer', 'Attacker'), text: () => t('Du bringst deine Figuren früh nach vorn und suchst den gegnerischen König.', 'You bring your pieces forward early and look for the enemy king.') },
    gambler: { name: () => t('Draufgänger', 'Daredevil'), text: () => t('Du gibst gern Material für offene Linien und schnelles Spiel.', 'You like to give material for open lines and fast play.') },
    strategist: { name: () => t('Stratege', 'Strategist'), text: () => t('Du hältst das Zentrum geschlossen und behältst die Figuren für später.', 'You keep the centre closed and save the pieces for later.') },
    technician: { name: () => t('Techniker', 'Technician'), text: () => t('Du tauschst früh und spielst klare, einfache Stellungen.', 'You trade early and play clear, simple positions.') },
    counter: { name: () => t('Konterspieler', 'Counterpuncher'), text: () => t('Du baust dich ruhig auf und lässt den Gegner kommen.', 'You build up calmly and let the opponent come.') },
    original: { name: () => t('Querdenker', 'Original thinker'), text: () => t('Du suchst Ungleichgewichte, vor allem Läufer gegen Springer.', 'You look for imbalances, above all bishop against knight.') },
    allrounder: { name: () => t('Allrounder', 'All-rounder'), text: () => t('Kein Stil sticht deutlich heraus. Du spielst von allem etwas.', 'No style stands out clearly. You play a bit of everything.') },
  }

  interface TraitText {
    low: () => string
    high: () => string
    /** "You ... more than 70% of the players" */
    more: (share: string) => string
    less: (share: string) => string
    /** the games on both sides, for the results */
    gamesHigh: () => string
    gamesLow: () => string
  }
  const TRAITS: Record<Trait, TraitText> = {
    advance: {
      low: () => t('Wartet ab', 'Waits'), high: () => t('Rückt vor', 'Advances'),
      more: (s) => t(`Du ziehst früher in die gegnerische Hälfte als ${s} der Spieler.`, `You enter the opponent's half earlier than ${s} of the players.`),
      less: (s) => t(`Du ziehst später in die gegnerische Hälfte als ${s} der Spieler.`, `You enter the opponent's half later than ${s} of the players.`),
      gamesHigh: () => t('in denen du früh vorrückst', 'in which you advance early'), gamesLow: () => t('in denen du abwartest', 'in which you wait'),
    },
    attack: {
      low: () => t('Spielt aufs ganze Brett', 'Plays all over the board'), high: () => t('Greift den König an', 'Attacks the king'),
      more: (s) => t(`Du hast öfter Figuren am gegnerischen König als ${s} der Spieler.`, `You have pieces near the enemy king more often than ${s} of the players.`),
      less: (s) => t(`Du hast seltener Figuren am gegnerischen König als ${s} der Spieler.`, `You have pieces near the enemy king less often than ${s} of the players.`),
      gamesHigh: () => t('mit viel Angriff auf den König', 'with much attack on the king'), gamesLow: () => t('mit wenig Angriff auf den König', 'with little attack on the king'),
    },
    keep: {
      low: () => t('Tauscht Figuren', 'Trades pieces'), high: () => t('Behält Figuren', 'Keeps pieces'),
      more: (s) => t(`Nach 20 Zügen sind mehr Figuren auf dem Brett als bei ${s} der Spieler.`, `After 20 moves more pieces are on the board than with ${s} of the players.`),
      less: (s) => t(`Nach 20 Zügen sind weniger Figuren auf dem Brett als bei ${s} der Spieler.`, `After 20 moves fewer pieces are on the board than with ${s} of the players.`),
      gamesHigh: () => t('mit vielen Figuren', 'with many pieces'), gamesLow: () => t('mit wenigen Figuren', 'with few pieces'),
    },
    closed: {
      low: () => t('Offenes Zentrum', 'Open centre'), high: () => t('Geschlossenes Zentrum', 'Closed centre'),
      more: (s) => t(`Dein Zentrum ist geschlossener als bei ${s} der Spieler.`, `Your centre is more closed than with ${s} of the players.`),
      less: (s) => t(`Dein Zentrum ist offener als bei ${s} der Spieler.`, `Your centre is more open than with ${s} of the players.`),
      gamesHigh: () => t('mit geschlossenem Zentrum', 'with a closed centre'), gamesLow: () => t('mit offenem Zentrum', 'with an open centre'),
    },
    risk: {
      low: () => t('Achtet auf Material', 'Guards material'), high: () => t('Opfert Material', 'Gives material'),
      more: (s) => t(`Du gibst in der Eröffnung öfter einen Bauern oder mehr als ${s} der Spieler.`, `You give a pawn or more in the opening more often than ${s} of the players.`),
      less: (s) => t(`Du gibst in der Eröffnung seltener einen Bauern oder mehr als ${s} der Spieler.`, `You give a pawn or more in the opening less often than ${s} of the players.`),
      gamesHigh: () => t('in denen du früh Material gibst', 'in which you give material early'), gamesLow: () => t('in denen du kein Material gibst', 'in which you give no material'),
    },
    imbalance: {
      low: () => t('Gleiche Leichtfiguren', 'Same minor pieces'), high: () => t('Läufer gegen Springer', 'Bishop against knight'),
      more: (s) => t(`Bei dir steht öfter Läufer gegen Springer als bei ${s} der Spieler.`, `You have bishop against knight more often than ${s} of the players.`),
      less: (s) => t(`Bei dir steht seltener Läufer gegen Springer als bei ${s} der Spieler.`, `You have bishop against knight less often than ${s} of the players.`),
      gamesHigh: () => t('mit Läufer gegen Springer', 'with bishop against knight'), gamesLow: () => t('mit gleichen Leichtfiguren', 'with the same minor pieces'),
    },
  }
  const SLOT_NAMES: Record<Slot, () => string> = {
    whiteFirst: () => t('Mit Weiß, ohne 1. e4', 'As White, without 1. e4'),
    whiteOpen: () => t('Mit Weiß nach 1. e4 e5', 'As White after 1. e4 e5'),
    blackE4: () => t('Mit Schwarz gegen 1. e4', 'As Black against 1. e4'),
    blackD4: () => t('Mit Schwarz gegen 1. d4', 'As Black against 1. d4'),
  }

  /** Share of a normal distribution below z */
  function below(z: number): number {
    const k = 1 / (1 + 0.2316419 * Math.abs(z))
    const tail = 0.3989423 * Math.exp((-z * z) / 2) * k * (0.3193815 + k * (-0.3565638 + k * (1.781478 + k * (-1.821256 + k * 1.330274))))
    return z > 0 ? 1 - tail : tail
  }
  /** With a larger standard error an average player cannot be told from others */
  const UNSURE = 1
  function describe(r: TraitResult): string {
    if (!r.marked && r.error > UNSURE) return t('Dafür reichen deine Partien noch nicht.', 'Your games are not enough for this yet.')
    if (!r.marked) return t('Etwa wie andere Spieler.', 'About like other players.')
    const share = `${Math.min(99, Math.round(below(Math.abs(r.position)) * 100))}${t(' %', '%')}`
    return r.position > 0 ? TRAITS[r.trait].more(share) : TRAITS[r.trait].less(share)
  }
  function result(r: TraitResult): string {
    const text = TRAITS[r.trait]
    const points = Math.round(Math.abs(r.gain!) * 100)
    const [good, bad] = r.better === 'high' ? [text.gamesHigh(), text.gamesLow()] : [text.gamesLow(), text.gamesHigh()]
    return t(`Du punktest besser in Partien, ${good}, als in Partien, ${bad}: ${points} Punkte mehr aus 100 Partien.`, `You score better in games ${good} than in games ${bad}: ${points} more points from 100 games.`).replaceAll(/Partien, mit ([^,:]*),?/g, 'Partien mit $1')
  }

  const style = $derived(profile.current?.style ?? null)
  /** Smaller differences between openings mean nothing */
  const FITS_FROM = 0.1
  const BEST = 3
  const slots = $derived(
    style
      ? SLOTS.map((slot) => {
          const all = style.openings.filter((o) => o.slot === slot)
          const best = all.filter((o) => o.fit >= FITS_FROM).slice(0, BEST)
          return { slot, best }
        })
      : [],
  )
  const own = $derived(style?.own ?? [])
  /** The best fit of each colour, but only where there is something to choose from */
  const favourites = $derived(
    (['white', 'black'] as const).flatMap((color) => {
      const list = own.filter((o) => CHOICES[o.slot].color === color && o.fit !== null)
      return list.length > 1 ? [{ color, ...list[0] }] : []
    }),
  )
  const FITS = {
    good: () => t('passt gut', 'fits well'),
    medium: () => t('passt mittel', 'fits so-so'),
    bad: () => t('passt weniger', 'fits less'),
    unknown: () => t('nicht vergleichbar', 'cannot be compared'),
  }
  const fitOf = (fit: number | null) => (fit === null ? 'unknown' : fit >= FITS_FROM ? 'good' : fit <= -FITS_FROM ? 'bad' : 'medium')
  const name = (o: { name: string }) => localName(o.name)
  const reasons = (o: OpeningAdvice) => o.because.slice(0, 2).map((b) => TRAITS[b.trait][b.high ? 'high' : 'low']()).join(', ')
  const played = (o: OpeningAdvice) => (o.played ? t(`spielst du schon (${o.played}-mal)`, `you already play it (${o.played} games)`) : t('neu für dich', 'new for you'))
  const headline = (s: StyleResult) => (s.second ? t(`${TYPES[s.type].name()} mit einem Zug zum Typ „${TYPES[s.second].name()}“`, `${TYPES[s.type].name()} with a touch of “${TYPES[s.second].name()}”`) : TYPES[s.type].name())
  /** The scales where the player differs, at least the most extreme one */
  const traits = $derived.by(() => {
    const all = style?.traits ?? []
    const marked = all.filter((r) => r.marked)
    const shown = marked.length || !all.length ? marked : [all.reduce((a, b) => (Math.abs(b.position) / b.error > Math.abs(a.position) / a.error ? b : a))]
    return { shown, rest: all.filter((r) => !shown.includes(r)) }
  })
  const good = $derived(style?.traits.filter((r) => r.better) ?? [])
</script>

{#snippet scales(list: TraitResult[])}
  <ul class="traits">
    {#each list as r (r.trait)}
      <li>
        <span class={{ strong: r.marked && r.position < 0 }}>{TRAITS[r.trait].low()}</span>
        <span class={['high', { strong: r.marked && r.position > 0 }]}>{TRAITS[r.trait].high()}</span>
        <span class="scale" aria-hidden="true"><i class={{ marked: r.marked }} style:left="{50 + r.position * 19}%"></i></span>
        <small>{describe(r)}</small>
      </li>
    {/each}
  </ul>
{/snippet}

{#if profile.current}
  <section aria-labelledby="style">
    <h2 id="style">{t('Dein Spielertyp', 'Your type of player')}</h2>
    {#if !style}
      <p class="note">{t(`Dafür braucht es mindestens ${MIN_GAMES} analysierte Partien.`, `This needs at least ${MIN_GAMES} analysed games.`)}</p>
    {:else}
      <p class="type">{headline(style)}</p>
      <p>{TYPES[style.type].text()} {#if style.second}{TYPES[style.second].text()}{/if}</p>

      <h3>{t('So spielst du', 'How you play')}</h3>
      <p class="note">{t('Der Punkt zeigt, wo du im Vergleich mit Spielern gleicher Wertung stehst. Die Mitte ist der Durchschnitt. Keine Seite ist besser als die andere.', 'The dot shows where you are compared with players of the same rating. The middle is the average. Neither side is better than the other.')}</p>
      {@render scales(traits.shown)}
      {#if traits.rest.length}
        <details>
          <summary>{t(`${traits.rest.length} weitere Skalen, etwa wie andere`, `${traits.rest.length} more scales, about like others`)}</summary>
          {@render scales(traits.rest)}
        </details>
      {/if}

      <h3>{t('Womit du punktest', 'What brings you points')}</h3>
      {#if good.length}
        <ul class="plain">{#each good as r (r.trait)}<li>{result(r)}</li>{/each}</ul>
      {:else}
        <p>{t('Bisher punktest du in allen Arten von Stellungen etwa gleich gut.', 'So far you score about equally well in all kinds of positions.')}</p>
      {/if}
      <p class="note">{t('Die Stärke der Gegner ist herausgerechnet. Hier steht nur, was kaum Zufall sein kann.', 'The strength of the opponents is taken into account. Only what is unlikely to be chance is listed.')}</p>

      {#if own.length}
        <h3>{t('Deine derzeitigen Eröffnungen', 'Your current openings')}</h3>
        {#if !style.openings.length}
          <p>{t('Dein Stil ist ausgeglichen. Deshalb passt keine Eröffnung besser als die andere.', 'Your style is balanced, so no opening fits better than another.')}</p>
        {:else}
          {#each favourites as f (f.color)}
            <p>{f.color === 'white' ? t('Mit Weiß passt am besten', 'As White the best fit is') : t('Mit Schwarz passt am besten', 'As Black the best fit is')}: <strong class="best">{name(f)}</strong></p>
          {/each}
        {/if}
        <div class="scroll">
          <table>
            <thead><tr><th>{t('Eröffnung', 'Opening')}</th><th>{t('Zu deinem Stil', 'For your style')}</th><th class="num">{t('12 Monate', '12 months')}</th><th class="num">{t('Insgesamt', 'In total')}</th><th class="num">{t('Punkte', 'Score')}</th></tr></thead>
            <tbody>
              {#each own as o (`${o.slot}-${o.name}`)}
                <tr>
                  <td>{name(o)}<br /><small>{SLOT_NAMES[o.slot]()}</small></td>
                  <td class={fitOf(o.fit)}>{FITS[fitOf(o.fit)]()}</td>
                  <td class="num">{o.recent}</td>
                  <td class="num">{o.games}</td>
                  <td class="num">{o.score.toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 0 })}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <p class="note">{t('Hier stehen Eröffnungen, die du selbst wählst und in den letzten zwölf Monaten mindestens dreimal gespielt hast. Die besten stehen oben. Sizilianisch mit Weiß fehlt zum Beispiel, weil Schwarz das entscheidet. Die Punkte gelten für alle deine Partien damit.', 'These are openings you choose yourself and played at least three times in the last twelve months, the best fit first. The Sicilian as White is missing, for example, because Black decides on it. The score is from all your games with it.')}</p>
      {/if}

      {#if style.openings.length}
        <h3>{t('Eröffnungen, die zu dir passen', 'Openings that fit you')}</h3>
        <div class="slots">
          {#each slots as s (s.slot)}
            <div class="card">
              <h4>{SLOT_NAMES[s.slot]()}</h4>
              {#if !s.best.length}<p>{t('Hier führt keine Eröffnung deutlich öfter zu deinen Stellungen als die anderen.', 'Here no opening leads to your kind of positions clearly more often than the others.')}</p>{/if}
              <ol>
                {#each s.best as o (o.name)}<li><strong>{name(o)}</strong>, {played(o)}<br /><small>{reasons(o)}</small></li>{/each}
              </ol>
            </div>
          {/each}
        </div>
        <p class="note">
          {t(
            'Grundlage ist, zu welchen Stellungen eine Eröffnung in 3.673 Partien anderer Spieler geführt hat. Verglichen werden nur Eröffnungen mit mindestens 30 Partien, deshalb fehlen seltenere wie Königsindisch. Es sind Anregungen. Wenn du mit deiner Eröffnung zufrieden bist, bleib dabei.',
            'This is based on the positions an opening led to in 3,673 games of other players. Only openings with at least 30 games are compared, so rarer ones such as the King\'s Indian are missing. These are ideas. If you are happy with your opening, keep it.',
          )}
        </p>
      {/if}
    {/if}
  </section>
{/if}

<style>
  .type { font-size: 1.4rem; font-weight: 600; margin: 0 0 0.3rem; color: var(--accent); }
  h3 { margin: 1.3rem 0 0.5rem; }
  details { margin: 0.8rem 0; }
  summary { cursor: pointer; color: var(--accent); }
  details[open] > summary { margin-bottom: 0.8rem; }
  .best, .good { color: var(--good); }
  .bad { color: var(--bad); }
  .medium, .unknown { color: var(--text-dim); }
  .scroll { overflow-x: auto; margin-bottom: 0.8rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th { text-align: left; color: var(--text-dim); font-weight: 500; }
  th, td { padding: 0.4rem 0.8rem 0.4rem 0; border-bottom: 1px solid var(--border); white-space: nowrap; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  h4 { margin: 0 0 0.5rem; font-size: 0.9rem; }
  ul, ol { margin: 0 0 0.8rem; }
  .traits { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 1.1rem 2rem; }
  .traits li { display: grid; grid-template-columns: 1fr 1fr; gap: 0.35rem; font-size: 0.9rem; color: var(--text-dim); align-content: start; }
  .high { text-align: right; }
  .strong { color: var(--text); font-weight: 600; }
  .scale { grid-column: 1 / -1; position: relative; height: 6px; margin: 4px 0; border-radius: 3px; background: linear-gradient(90deg, transparent calc(50% - 1px), var(--text-dim) 0 calc(50% + 1px), transparent 0) var(--surface-high); }
  .scale i { position: absolute; top: 50%; width: 14px; height: 14px; border-radius: 50%; translate: -50% -50%; background: var(--text-dim); border: 2px solid var(--ground); }
  .scale .marked { background: var(--accent); }
  small { grid-column: 1 / -1; color: var(--text-dim); }
  .plain { padding-left: 1.1rem; }
  .slots { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem; margin-bottom: 0.8rem; }
  .card { align-content: start; }
  .card ol { padding-left: 1.2rem; display: grid; gap: 0.5rem; font-size: 0.92rem; }
</style>
