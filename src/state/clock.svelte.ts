// The page can stay open for days, and repetitions are due at midnight.

const isSameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()

class Clock {
  /** Changes once a day, so that nothing is computed again in between */
  today = $state(Date.now())

  constructor() {
    if (typeof document === 'undefined') return
    const look = () => {
      const now = Date.now()
      if (!isSameDay(now, this.today)) this.today = now
    }
    setInterval(look, 60_000)
    // Browsers stop timers while a computer sleeps
    document.addEventListener('visibilitychange', look)
  }
}

export const clock = new Clock()
