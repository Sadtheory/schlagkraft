<script lang="ts">
  import { afterRaise, beforeRaise } from '../analysis/reference'
  import { leversOf } from '../plan/level'
  import { isIn, materialFor, topicFor, type Material } from '../plan/material'
  import { books } from '../state/books.svelte'
  import { language, t } from '../state/i18n.svelte'
  import { profile } from '../state/profile.svelte'
  import { TOPIC_NAMES } from './names'

  const board = $derived(profile.current?.board ?? null)
  const rating = $derived(profile.ownRating ?? board?.rating ?? 1500)
  /** An estimate is not exact to the point */
  const shownRating = $derived(!board ? '' : String(board.from === 'online' ? Math.round(board.rating / 50) * 50 : Math.round(board.rating)))
  /** What books printed before the raise call this level */
  const printed = $derived(Math.round(beforeRaise(rating) / 10) * 10)
  const raised = $derived(Math.round(afterRaise(profile.ownRating ?? 0)))
  /** Topics of proven weaknesses, then those of the next level */
  const weak = $derived([...new Set((profile.current?.skills ?? []).filter((s) => s.verdict === 'weakness').sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0)).map((s) => topicFor(s.skill)))])
  const levers = $derived([...new Set(leversOf(profile.current).flatMap((l) => l.topic ?? []))])
  /** One alternative is always visible if the best title is not available in the chosen language */
  const first = (best: Material, others: Material[]) => (others[0] && !isIn(best, language.current) ? 1 : 0)
  const suggestions = $derived(materialFor(rating, language.current, [...weak, ...levers]).map((s) => ({ ...s, shown: first(s.best, s.others) })))

  const LANGUAGES = { de: () => t('Deutsch', 'German'), en: () => t('Englisch', 'English') }
  const languagesOf = (m: Material) => (m.language === 'both' || m.translation ? t('Deutsch und Englisch', 'German and English') : LANGUAGES[m.language]())

  /** The same reviewer can have two pages about a book */
  function source(m: Material, i: number): string {
    const by = m.reviews![i].by
    const before = m.reviews!.slice(0, i).filter((r) => r.by === by).length
    return before ? `${by} (${before + 1})` : by
  }

  function rate(event: Event & { currentTarget: HTMLInputElement }) {
    const n = event.currentTarget.valueAsNumber
    profile.setOwnRating(n >= 100 && n <= 3500 ? Math.round(n) : null)
    event.currentTarget.value = profile.ownRating === null ? '' : String(profile.ownRating)
  }
</script>

{#snippet title(m: Material)}
  {#if m.url}<a href={m.url} target="_blank" rel="noreferrer">{m.title}</a>{:else}<strong>{m.title}</strong>{/if}, {m.author}{#if m.published}, {m.published}{/if}
  <span class="language">{languagesOf(m)}</span>{#if books.has(m.title)}{' '}<span class="fits">{t('hast du', 'you have it')}</span>{/if}
  {#if m.translation}<br /><span class="note">{m.language === 'en' ? t('Auf Deutsch', 'In German') : t('Auf Englisch', 'In English')}: {m.translation}</span>{/if}
  <br /><span class="note">
    {#if m.reviews}{t('Eingestuft nach', 'Level based on')}: {#each m.reviews as r, i (r.url)}{i ? ', ' : ''}<a href={r.url} target="_blank" rel="noreferrer">{source(m, i)}</a>{/each}
    {:else}{t('Einstufung nur geschätzt', 'Level only estimated')}{/if}{#if m.kind === 'course'}{' · '}{t('kostenloser Kurs', 'free course')}{/if}
  </span>
{/snippet}

<section aria-labelledby="books">
  <h2 id="books">{t('Bücher und Kurse', 'Books and courses')}</h2>
  <label>
    {t('Deine heutige DWZ oder Elo', 'Your current national or FIDE rating')}
    <input type="number" min="100" max="3500" value={profile.ownRating} placeholder={shownRating} onchange={rate} />
  </label>
  {#if profile.ownRating !== null && raised > profile.ownRating}
    <p class="note">{t(`Im Juni 2026 wurden DWZ unter 2110 einmalig angehoben. Falls ${profile.ownRating} noch deine alte DWZ ist, trag ${raised} ein.`, `In June 2026 German ratings (DWZ) below 2110 were raised once. If ${profile.ownRating} is still your old one, enter ${raised}.`)}</p>
  {/if}
  <p class="note">
    {#if board?.from === 'games'}{t(`Ohne Eingabe gelten ${shownRating} aus deinen letzten Turnierpartien, umgerechnet auf die heutige DWZ.`, `Without an entry ${shownRating} from your latest tournament games is used, converted to the ratings of today.`)}
    {:else if board?.from === 'online'}{t(`Ohne Eingabe gelten etwa ${shownRating}, grob geschätzt aus deinen Online-Wertungen. Trag deine echte Wertung ein, dann passen die Bücher besser.`, `Without an entry about ${shownRating} is used, a rough estimate from your online ratings. Enter your real rating for a better choice of books.`)}{/if}
    {t('Hier stehen nur Titel, die mehrere Rezensenten oder Trainer empfehlen. Einer pro Thema reicht. Zuerst steht der am besten geeignete, egal in welcher Sprache. Stufe und Reihenfolge richten sich nach Rezensionen und Listen von Trainern. Wo sie sich widersprechen, gilt die Mitte.', 'Only titles that several reviewers or coaches recommend are listed. One per topic is enough. The most suitable one comes first, whatever its language. Level and order follow reviews and lists of coaches. Where they disagree, the middle is taken.')}
  </p>

  {#if printed < Math.round(rating)}
    <p class="note">{t(`Die Bücher hier sind vor der DWZ-Anhebung vom Juni 2026 erschienen. Steht in einem Buch eine Wertung, entspricht deine heutige dort etwa ${printed}. Die Auswahl rechnet das schon um.`, `The books here were published before the German ratings were raised in June 2026. Where a book names a rating, yours of today equals about ${printed} there. The choice already takes this into account.`)}</p>
  {/if}

  <p class="note">{t('Du hast schon Bücher? Trag sie im', 'You already have books? Enter them in the')} <a href="#plan">{t('Wochenplan', 'weekly plan')}</a> {t('unter „Meine Literatur“ ein.', 'under “My books”.')}</p>

  <div class="topics">
    {#each suggestions as { topic, best, others, near, shown } (topic)}
      <div class="card">
        <h3>{TOPIC_NAMES[topic]()}{' '}
          {#if weak.includes(topic)}<span class="fits">{t('passt zu deiner Schwäche', 'fits your weakness')}</span>{:else if levers.includes(topic)}<span class="fits">{t('für dein nächstes Level', 'for your next level')}</span>{/if}
        </h3>
        <p><span class="note">{t('Am besten geeignet', 'Most suitable')}</span><br />{@render title(best)}</p>
        {#if near}<p class="note">{near === 'hard' ? t('Etwas über deiner Stufe. Ein leichteres mit guten Rezensionen kennen wir dafür nicht.', 'A little above your level. We know no easier one with good reviews.') : t('Etwas unter deiner Stufe. Ein schwereres mit guten Rezensionen kennen wir dafür nicht.', 'A little below your level. We know no harder one with good reviews.')}</p>{/if}
        {#if ![best, ...others].some((m) => isIn(m, language.current))}<p class="note">{t('Ein passendes Buch auf Deutsch kennen wir dafür nicht.', 'We know no suitable book in English for this.')}</p>{/if}
        {#if shown}<p><span class="note">{isIn(others[0], language.current) ? t('Alternative auf Deutsch', 'Alternative in English') : t('Alternative', 'Alternative')}</span><br />{@render title(others[0])}</p>{/if}
        {#if others.length > shown}
          <details>
            <summary>{t(`${others.length - shown} weitere`, `${others.length - shown} more`)}</summary>
            <ul>{#each others.slice(shown) as m (m.title)}<li>{@render title(m)}</li>{/each}</ul>
          </details>
        {/if}
      </div>
    {/each}
  </div>
</section>

<style>
  label { display: grid; gap: 0.25rem; font-size: 0.9rem; color: var(--text-dim); }
  input { width: 9rem; font-size: 1rem; color: var(--text); }
  .topics { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 18.75rem), 1fr)); gap: 1rem; margin-top: 1rem; }
  .card { align-content: start; font-size: 0.95rem; }
  h3 .fits { display: block; }
  .fits { font-size: 0.9rem; font-weight: normal; color: var(--good); }
  .language { font-size: 0.88rem; padding: 0.1rem 0.45rem; border: 1px solid var(--border); border-radius: 999px; color: var(--text-dim); white-space: nowrap; }
  ul { padding-left: 1.2rem; margin: 0.6rem 0 0; display: grid; gap: 0.5rem; }
  a, summary { color: var(--accent); }
  summary { cursor: pointer; }
</style>
