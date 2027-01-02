<script lang="ts">
  import { MATERIAL, type Topic } from '../plan/material'
  import { isFinished, MAX_PAGE, MAX_TITLE, TOPICS, type OwnBook } from '../plan/reading'
  import { books } from '../state/books.svelte'
  import { t } from '../state/i18n.svelte'
  import { bookTitle, TOPIC_NAMES } from './names'

  /** Books without a title in our list */
  const OTHER = 'other'
  let chosen = $state('')
  let title = $state('')
  let topic = $state<Topic>('tactics')
  const known = $derived(books.has(title))

  const groups = $derived(
    TOPICS.map((name) => ({ name, list: MATERIAL.filter((m) => m.kind === 'book' && m.topics[0] === name && !books.has(m.title)) })).filter((g) => g.list.length),
  )

  function add(event: SubmitEvent) {
    event.preventDefault()
    const listed = MATERIAL.find((m) => m.title === chosen)
    const book = listed ? { title: listed.title, topic: listed.topics[0] } : { title: title.trim(), topic }
    if (!book.title || books.has(book.title)) return
    books.add([{ ...book, page: 0, pages: null, planned: true }])
    chosen = title = ''
  }

  const whole = (input: HTMLInputElement, min: number) => (input.value !== '' && input.valueAsNumber >= min ? Math.min(MAX_PAGE, Math.round(input.valueAsNumber)) : null)

  function setPage(book: OwnBook, event: Event & { currentTarget: HTMLInputElement }) {
    // An empty field is no answer, so the old page stays
    const page = Math.min(whole(event.currentTarget, 0) ?? book.page, book.pages ?? MAX_PAGE)
    books.change(book.title, { page })
    event.currentTarget.value = String(page)
  }
  function setPages(book: OwnBook, event: Event & { currentTarget: HTMLInputElement }) {
    const pages = whole(event.currentTarget, 1)
    books.change(book.title, { pages, page: Math.min(book.page, pages ?? MAX_PAGE) })
    event.currentTarget.value = pages === null ? '' : String(pages)
  }
</script>

<p>{t('Trag ein, welche Bücher du hast. Der Plan baut sie dort ein, wo sie thematisch passen, und merkt sich, wie weit du bist.', 'Enter the books you own. The plan uses each one where its topic fits and remembers how far you are.')}</p>

<form class="card" onsubmit={add} aria-label={t('Buch hinzufügen', 'Add a book')}>
  <label>
    {t('Buch', 'Book')}
    <select bind:value={chosen}>
      <option value="">{t('Bitte wählen', 'Please choose')}</option>
      <option value={OTHER}>{t('Anderes Buch eintippen', 'Type in another book')}</option>
      {#each groups as g (g.name)}
        <optgroup label={TOPIC_NAMES[g.name]()}>{#each g.list as m (m.title)}<option value={m.title}>{bookTitle(m.title)}, {m.author}</option>{/each}</optgroup>
      {/each}
    </select>
  </label>
  {#if chosen === OTHER}
    <label>{t('Titel', 'Title')}<input bind:value={title} maxlength={MAX_TITLE} required /></label>
    <label>
      {t('Thema', 'Topic')}
      <select bind:value={topic}>{#each TOPICS as name (name)}<option value={name}>{TOPIC_NAMES[name]()}</option>{/each}</select>
    </label>
    {#if known}<p class="note">{t('Dieses Buch steht schon in deiner Liste.', 'This book is already in your list.')}</p>{/if}
  {/if}
  <div><button type="submit" disabled={!chosen || (chosen === OTHER && (!title.trim() || known))}>{t('Hinzufügen', 'Add')}</button></div>
</form>

{#if books.all.length}
  <ul aria-label={t('Deine Bücher', 'Your books')}>
    {#each books.all as b (b.title)}
      <li class="card">
        <div><strong>{bookTitle(b.title)}</strong><br /><span class="note">{TOPIC_NAMES[b.topic]()}{#if isFinished(b)}{' · '}{t('fertig gelesen', 'finished')}{/if}</span></div>
        <div class="pages">
          <label>{t('Ich bin auf Seite', 'I am on page')}<input type="number" min="0" max={b.pages ?? MAX_PAGE} value={b.page} onchange={(e) => setPage(b, e)} /></label>
          <label>{t('Seiten insgesamt', 'Pages in total')}<input type="number" min="1" max={MAX_PAGE} value={b.pages} onchange={(e) => setPages(b, e)} /></label>
        </div>
        {#if b.pages}<progress max={b.pages} value={b.page} aria-label={t('Gelesen', 'Read')}></progress>{/if}
        <div class="row">
          <label class="check"><input type="checkbox" checked={b.planned} onchange={(e) => books.change(b.title, { planned: e.currentTarget.checked })} /> {t('Im Wochenplan', 'In the weekly plan')}</label>
          <button type="button" class="link" aria-label={t(`${bookTitle(b.title)} entfernen`, `Remove ${bookTitle(b.title)}`)} onclick={() => books.remove(b.title)}>{t('Entfernen', 'Remove')}</button>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  form { max-width: 34rem; }
  ul { list-style: none; padding: 0; margin: 1rem 0 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17.5rem), 1fr)); gap: 1rem; }
  li { align-content: start; }
  .pages { display: grid; grid-template-columns: 1fr 1fr; gap: 0.8rem; }
  .pages input { width: 100%; font-size: 1rem; color: var(--text); }
  progress { width: 100%; height: 0.5rem; accent-color: var(--accent); }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; }
  .check { font-size: 0.95rem; }
</style>
