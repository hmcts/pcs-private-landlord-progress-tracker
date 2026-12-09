// Roadmap data for the templates, from the committed daily snapshots in data/snapshots/.
// The latest snapshot drives the Roadmap and Overview pages; all of them
// together give the story and bug burn-downs.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { burndownPoints, burndownSvg, roadmapSvg } from '../../scripts/lib/svg.ts'

const DIR = 'data/snapshots'
const STALE_AFTER_DAYS = 3 // the job runs Mon–Fri, so allow for a weekend

const isBug = (i) => i.type === 'Bug'

export default function () {
  const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort() : []
  if (!files.length) return { latest: null, stale: true }

  const snapshots = files.map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')))
  const latest = snapshots.at(-1)
  const today = new Date().toISOString().slice(0, 10)
  const ageDays = (Date.now() - Date.parse(latest.generatedAt)) / 86_400_000
  const stories = burndownPoints(snapshots, (i) => !isBug(i))
  const bugs = burndownPoints(snapshots, isBug)

  return {
    latest,
    stale: ageDays > STALE_AFTER_DAYS,
    pdf: existsSync('build/roadmap.pdf'),
    svg: latest.totals.epics ? roadmapSvg(latest, today) : '',
    storyBurndown: stories.some((p) => p.items)
      ? burndownSvg(stories, { id: 'story-burndown', title: 'Story burn-down', noun: 'stories and tasks', colour: '#1d70b8', trend: true })
      : '',
    bugBurndown: stories.some((p) => p.items)
      ? burndownSvg(bugs, { id: 'bug-burndown', title: 'Bug burn-down', noun: 'bugs', colour: '#d4351c', trend: false })
      : '',
    rows: latest.lanes.flatMap((l) => l.rows.map((r) => ({ ...r, items: r.items ?? [], lane: l.title }))),
  }
}
