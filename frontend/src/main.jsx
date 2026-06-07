import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CheckCircle2, Plus, RefreshCw, Save, Trash2, UserRound } from 'lucide-react'
import './styles.css'

const emptyForm = {
  name: '',
  category: '',
  quantity: '',
  productionDate: '',
  expiryDate: '',
  notes: '',
}

const emptyProfile = {
  id: '',
  name: '',
  email: '',
  avatarUrl: '',
  phone: '',
  bio: '',
}

const mockProfile = {
  id: 'mock-user',
  name: '家庭冰箱管理员',
  email: 'demo@example.com',
  avatarUrl: '',
  phone: '13800000000',
  bio: '关注冰箱、储物柜和临期食品，尽量让每一份食材都被好好吃掉。',
}

function App() {
  const [activeView, setActiveView] = useState('items')

  return (
    <main className="app-shell">
      <section className="topbar">
        <div>
          <p className="eyebrow">Food Expiry Reminder</p>
          <h1>{activeView === 'profile' ? '用户资料' : '食品过期提醒'}</h1>
        </div>
        <nav className="view-tabs" aria-label="Primary navigation">
          <button
            className={activeView === 'items' ? 'tab-button active' : 'tab-button'}
            onClick={() => setActiveView('items')}
          >
            食品清单
          </button>
          <button
            className={activeView === 'profile' ? 'tab-button active' : 'tab-button'}
            onClick={() => setActiveView('profile')}
          >
            <UserRound size={16} />
            资料
          </button>
        </nav>
      </section>

      {activeView === 'profile' ? <ProfilePage /> : <ItemsPage />}
    </main>
  )
}

function ItemsPage() {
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
    <section className="workspace">
      <form className="panel item-form" onSubmit={handleSubmit}>
        <div className="section-heading">
          <h2>添加商品</h2>
          <button className="icon-button" type="button" onClick={loadItems} title="刷新食品清单">
            <RefreshCw size={18} />
          </button>
        </div>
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
          sortedItems.map((item) => <FoodCard key={item.id} item={item} onDelete={handleDelete} />)
        )}
      </section>
    </section>
  )
}

function ProfilePage() {
  const [profile, setProfile] = useState(emptyProfile)
  const [initialProfile, setInitialProfile] = useState(emptyProfile)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [usingMock, setUsingMock] = useState(false)

  const hasChanges = useMemo(() => {
    return ['name', 'avatarUrl', 'phone', 'bio'].some((field) => profile[field] !== initialProfile[field])
  }, [profile, initialProfile])

  async function loadProfile() {
    setLoading(true)
    setError('')
    setSuccess('')
    try {
      const body = await requestJson('/api/profile')
      const nextProfile = normalizeProfile(body.data)
      setProfile(nextProfile)
      setInitialProfile(nextProfile)
      setUsingMock(false)
    } catch (err) {
      const fallback = normalizeProfile(mockProfile)
      setProfile(fallback)
      setInitialProfile(fallback)
      setUsingMock(true)
      setError(`资料接口暂不可用，当前显示本地占位数据。${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProfile()
  }, [])

  async function handleProfileSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')

    const payload = {
      id: profile.id,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      phone: profile.phone,
      bio: profile.bio,
    }

    try {
      if (usingMock) {
        await wait(350)
        setInitialProfile(profile)
        setSuccess('已在本地预览保存。后端接入后会写入真实资料。')
        return
      }

      const body = await requestJson('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const nextProfile = normalizeProfile({ ...profile, ...body.data, email: profile.email })
      setProfile(nextProfile)
      setInitialProfile(nextProfile)
      setSuccess('资料已保存。')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function updateProfile(field, value) {
    setProfile((current) => ({ ...current, [field]: value }))
  }

  return (
    <section className="profile-layout">
      <aside className="panel profile-summary">
        <AvatarPreview profile={profile} />
        <div>
          <h2>{profile.name || '未命名用户'}</h2>
          <p>{profile.email || '邮箱加载中'}</p>
        </div>
        {usingMock && <span className="mock-badge">本地占位</span>}
      </aside>

      <form className="panel profile-form" onSubmit={handleProfileSubmit}>
        <div className="section-heading">
          <div>
            <h2>资料设置</h2>
            <p>这些信息会用于提醒、联系和家庭库存协作展示。</p>
          </div>
          <button className="icon-button" type="button" onClick={loadProfile} title="重新加载资料">
            <RefreshCw size={18} />
          </button>
        </div>

        {loading ? (
          <div className="state-panel inline-state">资料加载中...</div>
        ) : (
          <>
            {error && <div className="error-banner">{error}</div>}
            {success && (
              <div className="success-banner">
                <CheckCircle2 size={18} />
                {success}
              </div>
            )}

            <div className="profile-grid">
              <label>
                昵称
                <input
                  value={profile.name}
                  onChange={(event) => updateProfile('name', event.target.value)}
                  required
                />
              </label>
              <label>
                邮箱
                <input value={profile.email} readOnly aria-readonly="true" />
              </label>
              <label>
                手机
                <input
                  value={profile.phone}
                  onChange={(event) => updateProfile('phone', event.target.value)}
                  placeholder="用于接收临期提醒"
                />
              </label>
              <label>
                头像链接
                <input
                  value={profile.avatarUrl}
                  onChange={(event) => updateProfile('avatarUrl', event.target.value)}
                  placeholder="https://..."
                />
              </label>
            </div>

            <label>
              个人简介
              <textarea
                rows="5"
                value={profile.bio}
                onChange={(event) => updateProfile('bio', event.target.value)}
                placeholder="写下你的饮食偏好、过敏信息或家庭分工。"
              />
            </label>

            <div className="form-actions">
              <button className="primary-button" disabled={saving || !hasChanges}>
                <Save size={18} />
                {saving ? '保存中' : '保存资料'}
              </button>
            </div>
          </>
        )}
      </form>
    </section>
  )
}

function AvatarPreview({ profile }) {
  if (profile.avatarUrl) {
    return <img className="avatar-preview" src={profile.avatarUrl} alt={`${profile.name || '用户'}头像`} />
  }

  const initials = (profile.name || profile.email || 'U').trim().slice(0, 2).toUpperCase()
  return <div className="avatar-preview avatar-fallback">{initials}</div>
}

async function requestJson(url, options) {
  const res = await fetch(url, options)
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.success) {
    throw new Error(body.message || '请求失败')
  }
  return body
}

function normalizeProfile(data = {}) {
  return {
    ...emptyProfile,
    ...data,
    email: data.email || emptyProfile.email,
  }
}

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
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
