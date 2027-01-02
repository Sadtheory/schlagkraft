import { mergeAnswers, type Answers } from '../import/study'
import { readStored, writeStored } from './stored'

/** What the user said about chapters of studies. Remembered, so that loading a study again asks only for new chapters. */
class StudyAnswers {
  /** Also those that are not stored yet, because the games were not imported */
  all = $state.raw<Answers>(readStored('study-answers', {}))

  store(answers: Answers): void {
    this.all = answers
    writeStored('study-answers', answers)
  }

  /** Adds those of a backup */
  add(answers: Answers): void {
    this.store(mergeAnswers(this.all, answers))
  }
}

export const studyAnswers = new StudyAnswers()
