import test from 'node:test'
import assert from 'node:assert/strict'
import { budgetPlan, moveLimit, savePlan } from './budgetPlan.js'

const categories = ['Books', 'Meals', 'Travel']
const limits = [{ category: 'Books', monthly_limit: 12 }]
const demo = budgetPlan(categories, limits, { Books: '0.10', Meals: '0.20' },
  { Books: 0.11, Meals: 0.18, Travel: 500 })

test('exact paise and untracked spending', () => {
  assert.equal(demo.total, 0.3)
  assert.deepEqual(demo.rows.map(r => r.remaining), [-1, 2, null])
  assert.equal(demo.over, 1)
})

test('clearing a limit and keeping an untouched one after refresh', () => {
  const updated = [...limits, { category: 'Meals', monthly_limit: 8 }]
  const plan = budgetPlan(categories, updated, { Books: '' }, {})
  assert.deepEqual(plan.changes, [['Books', 0]])
  assert.equal(plan.total, 8)
})

test('invalid edit prevents every write', async () => {
  for (const Books of ['-1', '1e3', '1.001', '12abc', 'Infinity', '999999999999999']) {
    const plan = budgetPlan(categories, limits, { Books, Meals: '5' }, {})
    assert.equal(plan.valid, false)
    assert.deepEqual(plan.changes, [])
    await assert.rejects(savePlan(plan, assert.fail, assert.fail), /Correct/)
  }
})

test('two writes, one refresh, no work for unchanged values', async () => {
  const calls = []
  await savePlan(demo, async c => calls.push(c), async () => calls.push('refresh'))
  assert.deepEqual(calls, ['Books', 'Meals', 'refresh'])
  await savePlan(budgetPlan(categories, limits, { Books: '12.00' }, {}), assert.fail, assert.fail)
})

test('partial failure reconciles before retry', async () => {
  let refreshed = 0
  await assert.rejects(savePlan(demo, async c => {
    if (c === 'Meals') throw Error()
  }, async () => refreshed++), /Meals/)
  assert.equal(refreshed, 1)
  const retry = budgetPlan(categories, [{ category: 'Books', monthly_limit: 0.1 }],
    { Books: '0.10', Meals: '0.20' }, {})
  assert.deepEqual(retry.changes, [['Meals', 0.2]])
})

test('stale data cannot report successful confirmation', async () => {
  await assert.rejects(savePlan(demo, async () => {}, async () => false), /reload/)
})


test('move unspent paise, retain other edits and persist both sides', async () => {
  const draft = { Travel: '3.05' }
  const spent = { Books: 11.9 }
  const before = budgetPlan(categories, limits, draft, spent)
  const patch = moveLimit(before, 'Books', 'Meals', '.10')
  assert.deepEqual(patch, { Books: '11.90', Meals: '0.10' })
  const after = budgetPlan(categories, limits, { ...draft, ...patch }, spent)
  assert.equal(after.total, before.total)
  assert.equal(after.rows[0].remaining, 0)
  const writes = []
  await savePlan(after, async (...args) => writes.push(args), async () => true)
  assert.deepEqual(writes, [['Books', 11.9], ['Meals', 0.1], ['Travel', 3.05]])
})

test('repeated moves use draft limits and allow a zero source', () => {
  const first = moveLimit(budgetPlan(categories, limits, {}, {}), 'Books', 'Meals', '12')
  assert.deepEqual(first, { Books: '0.00', Meals: '12.00' })
  const next = budgetPlan(categories, limits, first, {})
  assert.deepEqual(moveLimit(next, 'Meals', 'Books', '0.01'), { Meals: '11.99', Books: '0.01' })
})

test('reject overspending, invalid categories, malformed amounts and unsafe drafts', () => {
  const plan = budgetPlan(categories, limits, {}, { Books: 11.99 })
  for (const amount of ['0', '0.02', '-5', '.001', '1e2', '']) {
    assert.throws(() => moveLimit(plan, 'Books', 'Meals', amount))
  }
  for (const target of ['Books', 'Unknown']) {
    assert.throws(() => moveLimit(plan, 'Books', target, '.01'), /different/)
  }
  assert.throws(() => moveLimit(plan, 'Travel', 'Books', '.01'), /unspent/)
  const full = budgetPlan(categories, limits, { Meals: '1000000000000' }, {})
  assert.throws(() => moveLimit(full, 'Books', 'Meals', '.01'), /maximum/)
  const bad = budgetPlan(categories, limits, { Meals: 'oops' }, {})
  assert.throws(() => moveLimit(bad, 'Books', 'Meals', '.01'), /Correct/)
})
