import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { EpicRow, ItemRow, Snapshot } from '../scripts/lib/snapshot.ts'
import { bugPoints, burndownPoints, burndownSvg, esc, fmtDate, roadmapSvg, type BurndownOptions } from '../scripts/lib/svg.ts'

function row(key: string, p: Partial<EpicRow> = {}): EpicRow {
  return { key, url: `https://jira.example/browse/${key}`, summary: `${key} summary`, status: 'New', category: 'new',
    start: null, due: null, derived: 0, total: 0, counts: { done: 0, indeterminate: 0, new: 0 }, clashes: [], ...p }
}
function item(key: string, p: Partial<ItemRow> = {}): ItemRow {
  return { key, url: `https://jira.example/browse/${key}`, summary: `${key} title`, type: 'Story', status: 'New', category: 'new',
    start: '2026-11-02', due: '2026-11-30', forecast: false, ...p }
}
function snap(rows: EpicRow[]): Snapshot {
  return { date: '2026-11-20', generatedAt: '2026-11-20T06:00:00Z', title: 'Roadmap <test>', project: 'HDPI',
    jiraUrl: 'https://jira.example', start: '2026-11-02', end: '2027-01-31',
    lanes: [{ title: 'Private Landlord', subtitle: '', colour: '#1d70b8', rule: 'PrivateLandlord', rows }],
    clashes: [], withdrawn: [], dependencies: [],
    totals: { epics: rows.length, epicsDone: 0, items: 0, itemsDone: 0, undated: rows.filter((r) => !r.start).length } }
}

describe('roadmapSvg', () => {
  test('draws a bar, a milestone and an undated row', () => {
    const svg = roadmapSvg(snap([
      row('HDPI-1', { start: '2026-11-09', due: '2026-12-18', total: 4, counts: { done: 2, indeterminate: 1, new: 1 } }),
      row('HDPI-2', { start: '2027-01-15', due: '2027-01-15' }),
      row('HDPI-3'),
    ]), '2026-11-20')
    assert.match(svg, /^<svg [^>]*role="img"/)
    assert.match(svg, /<path d="M[^"]+Z"/) // milestone diamond
    assert.match(svg, /No dates in Jira/)
    assert.match(svg, /2 of 4 items done/)
    assert.match(svg, />Today</)
  })
  test('escapes text from Jira', () => {
    const svg = roadmapSvg(snap([row('HDPI-1', { summary: 'A & B <script>' })]), '2026-11-20')
    assert.ok(svg.includes('A &amp; B &lt;script&gt;'))
    assert.ok(svg.includes('Roadmap &lt;test&gt;'))
  })
  test('outlines clashes in red and numbers them', () => {
    const svg = roadmapSvg(snap([row('HDPI-1', { start: '2026-11-09', due: '2026-12-18', clashes: [1] })]), '2026-11-20')
    assert.match(svg, /stroke="#d4351c"/)
    assert.match(svg, /⚠1/)
  })
  test('draws a row per ticket under its epic, forecasts dashed', () => {
    const svg = roadmapSvg(snap([row('HDPI-1', { items: [
      item('HDPI-11', { summary: '1. A very long ticket title that will not fit in the label column', category: 'done' }),
      item('HDPI-12', { start: '2026-12-01', due: '2027-01-31', forecast: true }),
    ] })]), '2026-11-20')
    assert.ok(svg.indexOf('>HDPI-1<') < svg.indexOf('>HDPI-11<'))
    assert.ok(svg.indexOf('>HDPI-11<') < svg.indexOf('>HDPI-12<'))
    assert.match(svg, /1\. A very long ticket title that will…/)
    assert.equal((svg.match(/<rect [^>]*stroke-dasharray="4 3"[^>]*><title>/g) ?? []).length, 1)
    assert.match(svg, /<title>HDPI-12 HDPI-12 title · New · Forecast 1 Dec 2026 to 31 Jan 2027<\/title>/)
    assert.match(svg, /Forecast: no dates in Jira yet/)
    assert.match(svg, /2 tickets from/)
  })
  test('leaves the forecast key out when no ticket is a forecast', () => {
    const svg = roadmapSvg(snap([row('HDPI-1', { items: [item('HDPI-11', { category: 'done' })] })]), '2026-11-20')
    assert.match(svg, />To do</)
    assert.doesNotMatch(svg, /Forecast/)
  })
  test('renders an old snapshot with no tickets', () => {
    const svg = roadmapSvg(snap([row('HDPI-1', { start: '2026-11-09', due: '2026-12-18' })]), '2026-11-20')
    assert.match(svg, />HDPI-1</)
    assert.doesNotMatch(svg, /Forecast/)
    assert.match(svg, /viewBox="0 0 960 114"/) // header, lane and one epic row only
  })
  test('leaves out the today marker outside the timeline', () => {
    assert.doesNotMatch(roadmapSvg(snap([row('HDPI-1')]), '2027-06-01'), />Today</)
  })
})

const STORIES: BurndownOptions = { id: 'story-burndown', title: 'Story burn-down', noun: 'stories and tasks', colour: '#1d70b8', trend: true }
const BUGS: BurndownOptions = { id: 'bug-burndown', title: 'Bug burn-down', noun: 'bugs', colour: '#d4351c', trend: false }

describe('burndownSvg', () => {
  test('draws the items left from 1 December and a dotted line to none on 1 April', () => {
    const svg = burndownSvg([
      { date: '2026-11-20', items: 12, itemsDone: 0 },
      { date: '2026-12-01', items: 10, itemsDone: 2 },
      { date: '2026-12-08', items: 14, itemsDone: 5 },
    ], STORIES)
    assert.equal((svg.match(/<path /g) ?? []).length, 2)
    assert.match(svg, /stroke-dasharray="2 5"/)
    assert.match(svg, />1 Dec 2026</)
    assert.match(svg, />1 Apr 2027</)
    assert.match(svg, />9</) // the most left, 14 - 5, tops the axis
    assert.match(svg, /9 of 14 stories and tasks were still to do, against a target of none by 1 Apr 2027/)
    assert.match(svg, /<title id="story-burndown-title">Story burn-down<\/title>/)
  })
  test('says so when no snapshot falls in the range', () => {
    const svg = burndownSvg([{ date: '2026-11-20', items: 12, itemsDone: 0 }], STORIES)
    assert.equal((svg.match(/<path /g) ?? []).length, 0)
    assert.match(svg, /No snapshots between 1 Dec 2026 and 1 Apr 2027/)
  })
  test('leaves out the dotted line when asked to', () => {
    const svg = burndownSvg([
      { date: '2026-12-01', items: 0, itemsDone: 0 },
      { date: '2026-12-08', items: 3, itemsDone: 1 },
    ], BUGS)
    assert.equal((svg.match(/<path /g) ?? []).length, 1)
    assert.doesNotMatch(svg, /stroke-dasharray/)
    assert.match(svg, /stroke="#d4351c"/)
    assert.match(svg, /aria-labelledby="bug-burndown-title bug-burndown-desc"/)
    assert.match(svg, /On 8 Dec 2026, 2 of 3 bugs were still to do\.</)
  })
})

test('bugPoints counts labelled bugs and bugs under epics once each', () => {
  const bug = (key: string, category = 'new') => ({ key, url: '', status: '', category })
  const snapshots: Snapshot[] = [
    { ...snap([row('HDPI-1', { items: [item('HDPI-11'), item('HDPI-12', { type: 'Bug', category: 'done' })] })]), date: '2026-12-01',
      bugs: [bug('HDPI-12', 'done'), bug('HDPI-50'), bug('HDPI-51', 'done')] },
    { ...snap([row('HDPI-1')]), date: '2026-11-20' },
  ]
  assert.deepEqual(bugPoints(snapshots), [
    { date: '2026-12-01', items: 3, itemsDone: 2 },
    { date: '2026-11-20', items: 0, itemsDone: 0 },
  ])
})

describe('burndownPoints', () => {
  test('counts the tickets kept in each snapshot, and those done', () => {
    const s = (date: string, items: ItemRow[]): Snapshot => ({ ...snap([row('HDPI-1', { items })]), date })
    const snapshots = [
      s('2026-12-01', [item('HDPI-11'), item('HDPI-12', { type: 'Bug' })]),
      s('2026-12-02', [item('HDPI-11', { category: 'done' }), item('HDPI-12', { type: 'Bug', category: 'done' }), item('HDPI-13', { type: 'Bug' })]),
      { ...snap([row('HDPI-1')]), date: '2026-11-20' },
    ]
    assert.deepEqual(burndownPoints(snapshots, (i) => i.type === 'Bug'), [
      { date: '2026-12-01', items: 1, itemsDone: 0 },
      { date: '2026-12-02', items: 2, itemsDone: 1 },
      { date: '2026-11-20', items: 0, itemsDone: 0 },
    ])
    assert.deepEqual(burndownPoints(snapshots, (i) => i.type !== 'Bug').map((p) => [p.items, p.itemsDone]), [[1, 0], [1, 1], [0, 0]])
  })
})

test('fmtDate and esc', () => {
  assert.equal(fmtDate('2026-11-02'), '2 Nov 2026')
  assert.equal(esc('"<&>'), '&quot;&lt;&amp;&gt;')
})
