// Keep editable amounts as text until validated. All arithmetic uses integer paise.
function paise(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return 0
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(value) && value <= 1e14 ? value : null
}

export function budgetPlan(categories, limits, edits, spent) {
  const current = new Map(limits.map(b => [b.category, b.monthly_limit]))
  const changes = []
  let total = 0
  let over = 0
  const rows = categories.map(category => {
    const saved = current.get(category) ?? 0
    const value = edits[category] ?? (saved ? String(saved) : '')
    const limit = paise(value)
    const used = Math.round((spent[category] ?? 0) * 100)
    if (limit == null) return { category, value, invalid: true }
    if (limit !== paise(saved)) changes.push([category, limit / 100])
    total += limit
    const remaining = limit ? limit - used : null
    if (remaining < 0) over++
    return { category, value, remaining }
  })
  const valid = !rows.some(r => r.invalid) && Number.isSafeInteger(total)
  return { rows, changes: valid ? changes : [], valid, total: total / 100, over }
}

// A failed write may follow successful ones. Reconcile once, even on failure.
export async function savePlan(plan, write, refresh) {
  if (!plan.valid) throw new Error('Correct the limits before saving.')
  if (!plan.changes.length) return
  try {
    for (const [category, value] of plan.changes) {
      try {
        await write(category, value)
      } catch {
        throw new Error('Could not confirm ' + category + '. Earlier changes may have saved. Review and retry.')
      }
    }
  } finally {
    if (await refresh() === false) throw new Error('Could not reload limits. Check your connection and retry.')
  }
}


// Stage both limits together. The caller retains edits for unrelated categories.
export function moveLimit(plan, from, to, raw) {
  if (!plan.valid) throw new Error('Correct the limits before moving money.')
  const source = plan.rows.find(row => row.category === from)
  const target = plan.rows.find(row => row.category === to)
  if (!source || !target || from === to) throw new Error('Choose two different categories.')
  const amount = paise(raw)
  if (!amount) throw new Error('Enter a positive amount with up to two decimals.')
  const available = source.remaining
  const balance = paise(source.value) - amount
  if (!Number.isSafeInteger(available) || available < amount || balance < 0) {
    throw new Error('Move only the unspent part of an existing limit.')
  }
  const revised = paise(target.value) + amount
  if (revised > 1e14) throw new Error('Destination exceeds the maximum limit.')
  const decimal = cents => (cents / 100).toFixed(2)
  return { [from]: decimal(balance), [to]: decimal(revised) }
}
