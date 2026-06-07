import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Plus, Trash2, RefreshCw } from 'lucide-react'
import './styles.css'

const emptyForm = {
  name: '',
  category: '',
  quantity: '',
  productionDate: '',
  expiryDate: '',
  notes: '',
}

function App() {
  const [items, setItems] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate))
  }, [items])

  async function loadItems() {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/items')
      const body = await res.json()
      if (!res.ok || !body.success) {
        throw new Error(body.message || 'Failed to load items')
      }
      setItems(body.data || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadItems()
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const body = await res.json()
      if (!res.ok || !body.success) {
        throw new Error(body.message || 'Failed to create item')
      }
      setItems((current) => [...current, body.data])
      setForm(emptyForm)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id) {
    setError('')
    try {
      const res = await fetch(`/api/items/${id}`, { method: 'DELETE' })
      const body = await res.json()
      if (!res.ok || !body.success) {
        throw new Error(body.message || 'Failed to delete item')
      }
      setItems((current) => current.filter((item) => item.id !== id))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <main className="app-shell">
      <section className="topbar">
        <div>
          <p className="eyebrow">Food Expiry Reminder</p>
          <h1>食品过期提醒</h1>
        </div>
        <button className="icon-button" onClick={loadItems} title="Refresh items">
          <RefreshCw size={18} />
        </button>
      </section>

      <section className="workspace">
        <form className="panel item-form" onSubmit={handleSubmit}>
          <h2>添加商品</h2>
          <label>
            名称
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
          </label>
          <label>
            分类
            <input
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
            />
          </label>
          <label>
            数量
            <input
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
            />
          </label>
          <div className="date-grid">
            <label>
              生产日期
              <input
                type="date"
                value={form.productionDate}
                onChange={(event) => setForm({ ...form, productionDate: event.target.value })}
              />
            </label>
            <label>
              过期日期
              <input
                type="date"
                value={form.expiryDate}
                onChange={(event) => setForm({ ...form, expiryDate: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            备注
            <textarea
              rows="3"
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </label>
          <button className="primary-button" disabled={saving}>
            <Plus size={18} />
            {saving ? '保存中' : '添加'}
          </button>
        </form>

        <section className="item-list">
          {error && <div className="error-banner">{error}</div>}
          {loading ? (
            <div className="panel state-panel">加载中...</div>
          ) : sortedItems.length === 0 ? (
            <div className="panel state-panel">还没有商品，先添加一个。</div>
          ) : (
            sortedItems.map((item) => (
              <FoodCard key={item.id} item={item} onDelete={handleDelete} />
            ))
          )}
        </section>
      </section>
    </main>
  )
}

function FoodCard({ item, onDelete }) {
  const daysLeft = getDaysLeft(item.expiryDate)
  const level = getRiskLevel(daysLeft)

  return (
    <article className={`food-card ${level}`}>
      <div>
        <div className="card-header">
          <h3>{item.name}</h3>
          <span>{formatDaysLeft(daysLeft)}</span>
        </div>
        <p className="meta">
          {item.category || '未分类'} · {item.quantity || '未填写数量'}
        </p>
        <p className="date-line">过期日期：{item.expiryDate}</p>
        {item.notes && <p className="notes">{item.notes}</p>}
      </div>
      <button className="icon-button danger" onClick={() => onDelete(item.id)} title="Delete item">
        <Trash2 size={18} />
      </button>
    </article>
  )
}

function getDaysLeft(expiryDate) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const expiry = new Date(expiryDate)
  expiry.setHours(0, 0, 0, 0)
  return Math.ceil((expiry - today) / 86400000)
}

function getRiskLevel(daysLeft) {
  if (daysLeft < 0) return 'expired'
  if (daysLeft <= 3) return 'urgent'
  if (daysLeft <= 7) return 'warning'
  return 'fresh'
}

function formatDaysLeft(daysLeft) {
  if (daysLeft < 0) return `已过期 ${Math.abs(daysLeft)} 天`
  if (daysLeft === 0) return '今天过期'
  return `剩余 ${daysLeft} 天`
}

createRoot(document.getElementById('root')).render(<App />)
