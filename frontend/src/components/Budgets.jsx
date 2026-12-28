import { useState } from 'react'

import { budgetPlan, savePlan } from '../budgetPlan.js'
import { moneyExact as money } from '../format.js'
import RememberedPayees from './RememberedPayees.jsx'

export default function Budgets({ categories, limits, spentByCategory, onSave, onRefresh, onSignOut }) {
  const [draft, setDraft] = useState({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const [error, setError] = useState('')
  const plan = budgetPlan(categories, limits, draft, spentByCategory)

  async function save() {
    if (busy || !plan.valid) return
    setBusy(true)
    setSaved(false)
    setError('')
    try {
      await savePlan(plan, onSave, onRefresh)
      setDraft({})
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="card">
        <div className="card-head">
          <h2 className="card-title">Monthly limits</h2>
          <span className="card-sub">{plan.valid ? 'Total ' + money(plan.total) + ' · ' + plan.over + ' over limit' : 'Check limits'}</span>
        </div>

        <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-2)' }}>
          Leave a category blank or set it to 0 to stop tracking a budget for it.
        </p>

        {!categories.length && <p role="status">No categories available. Refresh to try again.</p>}
        {plan.rows.map(({ category: c, value, invalid, remaining }) => {
          const spent = spentByCategory[c] || 0
          return (
            <div className="field" key={c} style={{ marginBottom: 10 }}>
              <label htmlFor={`b-${c}`}>
                {c}
                {spent > 0 && <span style={{ color: 'var(--muted)', fontWeight: 400 }}> · {money(spent)} spent</span>}
              </label>
              <input
                id={`b-${c}`}
                type="text"
                inputMode="decimal"
                disabled={busy}
                aria-invalid={!!invalid}
                aria-describedby={`status-${c}`}
                placeholder="0"
                value={value}
                onChange={(e) => {
                  setSaved(false)
                  setError('')
                  setDraft({ ...draft, [c]: e.target.value })
                }}
              />
              <small id={`status-${c}`}>
                {invalid ? 'Enter a non-negative amount up to ₹1 trillion with at most two decimals.'
                  : remaining == null ? 'No limit'
                  : remaining < 0 ? money(-remaining / 100) + ' over limit'
                  : money(remaining / 100) + ' remaining'}
              </small>
            </div>
          )
        })}

        {error && <p role="alert">{error}</p>}
        {saved && <div role="status" className="banner ok" style={{ marginBottom: 12 }}>Budgets saved.</div>}

        <button className="btn" onClick={save} disabled={busy || !plan.changes.length}>
          {busy ? 'Saving…' : 'Save budgets'}
        </button>
      </section>

      <RememberedPayees categories={categories} onChanged={onRefresh} />

      {onSignOut && (
        <div style={{ marginTop: 8, paddingTop: 16, textAlign: 'center' }}>
          <button
            onClick={onSignOut}
            style={{
              background: 'none', border: 0, padding: '6px 10px',
              color: 'var(--muted)', fontSize: 13, textDecoration: 'underline',
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </>
  )
}
