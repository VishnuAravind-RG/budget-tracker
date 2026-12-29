import { useState } from 'react'

import { budgetPlan, moveLimit, savePlan } from '../budgetPlan.js'
import { moneyExact as money } from '../format.js'
import RememberedPayees from './RememberedPayees.jsx'

export default function Budgets({ categories, limits, spentByCategory, spendingReady, onSave, onRefresh, onSignOut }) {
  const [draft, setDraft] = useState({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const [error, setError] = useState('')
  const plan = budgetPlan(categories, limits, draft, spentByCategory)

  const [notice, setNotice] = useState('')

  function move(event) {
    event.preventDefault()
    if (busy || !spendingReady) return
    const form = event.currentTarget
    const fields = new FormData(form)
    setSaved(false)
    setNotice('')
    setError('')
    try {
      const patch = moveLimit(plan, fields.get('from'), fields.get('to'), fields.get('amount'))
      setDraft({ ...draft, ...patch })
      setNotice(Object.entries(patch).map(([name, value]) => name + ' ₹' + value).join(' · ')
        + '. Review the new limits and save budgets.')
      form.reset()
    } catch (err) {
      setNotice(err.message)
    }
  }

  async function save() {
    if (busy || !plan.valid) return
    setNotice('')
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

        {categories.length > 1 && (
          <form onSubmit={move}>
            <fieldset disabled={busy || !spendingReady} style={{ minWidth: 0, marginBottom: 16 }}>
              <legend>Move unspent limit</legend>
              {['from', 'to'].map(name => (
                <div className="field" key={name}>
                  <label htmlFor={'move-' + name}>{name === 'from' ? 'From' : 'To'}</label>
                  <select id={'move-' + name} name={name} required defaultValue=""
                    style={{ width: '100%', minHeight: 44 }}>
                    <option value="" disabled>Choose category</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              ))}
              <div className="field">
                <label htmlFor="move-amount">Amount (₹)</label>
                <input id="move-amount" name="amount" inputMode="decimal" required />
              </div>
              <button className="btn" type="submit">Preview move</button>
              <p role="status">{spendingReady ? notice : "Load monthly spending to preview a move."}</p>
            </fieldset>
          </form>
        )}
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
                  setNotice('')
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
