/**
 * newCommitsStore.ts
 * In-memory pub/sub store for sprint commits made in the current browser session.
 * Lets AnalysisWizard → SprintRoadmap communicate without a shared parent.
 */

export interface NewCommit {
  journeyId:    string
  journeyName:  string
  market:       string
  pod:          string
  processName:  string
  sprintStart:  number
  sprintEnd:    number
  fteMonthly:   number
  itemCount:    number
  committedAt:  string   // ISO timestamp
}

type Listener = (commits: NewCommit[]) => void

const _commits: NewCommit[] = []
const _listeners = new Set<Listener>()

function _notify() {
  for (const fn of _listeners) fn([..._commits])
}

/** Add a newly confirmed commit and notify all subscribers. */
export function addNewCommit(c: NewCommit) {
  _commits.unshift(c)       // newest first
  _notify()
}

/** Return a snapshot of all session commits (newest first). */
export function getNewCommits(): NewCommit[] {
  return [..._commits]
}

/** Subscribe to changes. Returns an unsubscribe function. */
export function subscribeNewCommits(fn: Listener): () => void {
  _listeners.add(fn)
  return () => _listeners.delete(fn)
}

/** Clear the session commit list (e.g. after user dismisses the banner). */
export function clearNewCommits() {
  _commits.length = 0
  _notify()
}
