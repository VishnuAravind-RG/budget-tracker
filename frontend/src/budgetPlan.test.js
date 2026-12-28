import test from 'node:test'
import assert from 'node:assert/strict'
import { budgetPlan, savePlan } from './budgetPlan.js'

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
