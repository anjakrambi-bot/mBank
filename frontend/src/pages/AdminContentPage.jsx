import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BookOpen, Edit2, Plus, Trash2, X } from 'lucide-react'
import api from '../services/api'
import Button from '../components/ui/Button'
import InputField from '../components/ui/InputField'
import Loader from '../components/ui/Loader'

const BLANK_FORM = {
  title: '',
  summary: '',
  body: '',
  video_url: '',
  status: 'DRAFT',
  cover_media_id: null,
}

function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function StatusPill({ status }) {
  const styles =
    status === 'PUBLISHED'
      ? 'bg-emerald-50 text-emerald-700'
      : 'bg-amber-50 text-amber-700'
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles}`}>
      {status === 'PUBLISHED' ? 'Published' : 'Draft'}
    </span>
  )
}

export default function AdminContentPage() {
  const [articles, setArticles] = useState([])
  const [loadStatus, setLoadStatus] = useState('idle')
  const [loadError, setLoadError] = useState(null)

  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)   // article object being edited, or null for create
  const [form, setForm] = useState(BLANK_FORM)
  const [coverFile, setCoverFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)

  const [deleting, setDeleting] = useState(null)  // article id being deleted

  const loadArticles = () => {
    setLoadStatus('loading')
    setLoadError(null)
    api
      .get('/api/content', { params: { limit: 100 } })
      .then(({ data }) => {
        setArticles(data.articles)
        setLoadStatus('success')
      })
      .catch((err) => {
        setLoadError(err.response?.data?.detail ?? 'Failed to load articles.')
        setLoadStatus('error')
      })
  }

  useEffect(() => {
    loadArticles()
  }, [])

  const openCreate = () => {
    setEditing(null)
    setForm(BLANK_FORM)
    setCoverFile(null)
    setSaveError(null)
    setShowForm(true)
  }

  const openEdit = (article) => {
    setEditing(article)
    setForm({
      title: article.title,
      summary: article.summary ?? '',
      body: article.body ?? '',
      video_url: article.video_url ?? '',
      status: article.status,
      cover_media_id: null,   // re-upload to change
    })
    setCoverFile(null)
    setSaveError(null)
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
    setSaveError(null)
  }

  const handleField = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setSaveError(null)

    try {
      let cover_media_id = form.cover_media_id

      // Upload cover image first if provided
      if (coverFile) {
        const fd = new FormData()
        fd.append('file', coverFile)
        const { data: mediaData } = await api.post('/api/content/media', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        cover_media_id = mediaData.id
      }

      const payload = {
        title: form.title.trim(),
        summary: form.summary.trim() || null,
        body: form.body.trim(),
        video_url: form.video_url.trim() || null,
        status: form.status,
        ...(cover_media_id ? { cover_media_id } : {}),
      }

      if (editing) {
        await api.put(`/api/content/${editing.id}`, payload)
      } else {
        await api.post('/api/content', payload)
      }

      closeForm()
      loadArticles()
    } catch (err) {
      setSaveError(err.response?.data?.detail ?? 'Failed to save article.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (article) => {
    if (!window.confirm(`Delete "${article.title}"? This cannot be undone.`)) return
    setDeleting(article.id)
    try {
      await api.delete(`/api/content/${article.id}`)
      setArticles((prev) => prev.filter((a) => a.id !== article.id))
    } catch (err) {
      alert(err.response?.data?.detail ?? 'Failed to delete.')
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <Link
            to="/admin"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Back to admin dashboard"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="flex items-center gap-2 flex-1">
            <BookOpen size={18} className="text-blue-600" aria-hidden="true" />
            <h1 className="text-lg font-bold text-slate-900">Content Management</h1>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus size={14} aria-hidden="true" />
            New Article
          </Button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {/* Inline article form */}
        {showForm && (
          <section
            aria-labelledby="form-heading"
            className="mb-8 rounded-2xl border border-blue-200 bg-white shadow-sm p-6"
          >
            <div className="flex items-center justify-between mb-5">
              <h2 id="form-heading" className="text-base font-semibold text-slate-900">
                {editing ? 'Edit Article' : 'New Article'}
              </h2>
              <button
                onClick={closeForm}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100
                           focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                aria-label="Close form"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate>
              <div className="space-y-4">
                <InputField
                  label="Title *"
                  autoFocus
                  name="title"
                  value={form.title}
                  onChange={handleField}
                  required
                  maxLength={300}
                  placeholder="e.g. Understanding Compound Interest"
                />

                <div>
                  <label className="form-label" htmlFor="cms-summary">Summary</label>
                  <textarea
                    id="cms-summary"
                    name="summary"
                    value={form.summary}
                    onChange={handleField}
                    rows={2}
                    maxLength={1000}
                    placeholder="Short description shown in the article list"
                    className="form-input resize-none"
                  />
                </div>

                <div>
                  <label className="form-label" htmlFor="cms-body">Body *</label>
                  <textarea
                    id="cms-body"
                    name="body"
                    value={form.body}
                    onChange={handleField}
                    rows={8}
                    required
                    placeholder="Write the full article content here…"
                    className="form-input resize-y font-mono text-sm"
                  />
                </div>

                <InputField
                  label="Video URL"
                  name="video_url"
                  type="url"
                  value={form.video_url}
                  onChange={handleField}
                  placeholder="https://www.youtube.com/watch?v=..."
                  hint="Paste a YouTube or Vimeo link to embed a video."
                />

                {/* Cover image upload */}
                <div>
                  <label className="form-label" htmlFor="cms-cover">
                    Cover Image {editing?.cover_stored_name ? '(upload to replace)' : ''}
                  </label>
                  {editing?.cover_stored_name && !coverFile && (
                    <img
                      src={`/api/content/media/${editing.cover_stored_name}`}
                      alt="Current cover"
                      className="mb-2 h-24 rounded-lg object-cover border border-slate-200"
                    />
                  )}
                  <input
                    id="cms-cover"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-sm text-slate-600
                               file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0
                               file:text-xs file:font-medium file:bg-blue-50 file:text-blue-600
                               hover:file:bg-blue-100"
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    JPEG, PNG, WebP or GIF · max 10 MB
                  </p>
                </div>

                {/* Status */}
                <fieldset>
                  <legend className="form-label">Status</legend>
                  <div className="flex gap-4 mt-1">
                    {['DRAFT', 'PUBLISHED'].map((s) => (
                      <label key={s} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="status"
                          value={s}
                          checked={form.status === s}
                          onChange={handleField}
                          className="accent-blue-600"
                        />
                        <span className="text-sm text-slate-700">
                          {s === 'DRAFT' ? 'Draft' : 'Published'}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              {saveError && (
                <p role="alert" className="mt-4 text-sm text-red-600">{saveError}</p>
              )}

              <div className="flex justify-end gap-2 mt-6">
                <Button type="button" variant="outline" size="sm" onClick={closeForm}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={saving}>
                  {editing ? 'Save Changes' : 'Create Article'}
                </Button>
              </div>
            </form>
          </section>
        )}

        {/* Article list */}
        {loadStatus === 'loading' && <Loader />}

        {loadStatus === 'error' && (
          <p role="alert" className="text-red-600 text-sm">{loadError}</p>
        )}

        {loadStatus === 'success' && articles.length === 0 && (
          <div className="text-center py-20">
            <BookOpen size={40} className="text-slate-300 mx-auto mb-4" aria-hidden="true" />
            <p className="text-slate-500 mb-4">No articles yet.</p>
            <Button size="sm" onClick={openCreate}>
              <Plus size={14} aria-hidden="true" />
              Create the first article
            </Button>
          </div>
        )}

        {loadStatus === 'success' && articles.length > 0 && (
          <ul className="space-y-3" aria-label="Article list">
            {articles.map((article) => (
              <li
                key={article.id}
                className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4"
              >
                {/* Cover thumbnail */}
                {article.cover_stored_name ? (
                  <img
                    src={`/api/content/media/${article.cover_stored_name}`}
                    alt=""
                    aria-hidden="true"
                    className="w-14 h-14 rounded-lg object-cover flex-shrink-0 border border-slate-100"
                  />
                ) : (
                  <div
                    className="w-14 h-14 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0"
                    aria-hidden="true"
                  >
                    <BookOpen size={22} className="text-slate-400" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{article.title}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <StatusPill status={article.status} />
                    <span className="text-xs text-slate-400">
                      {formatDate(article.published_at || article.created_at)}
                    </span>
                    <span className="text-xs text-slate-400">· {article.author_name}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {article.status === 'PUBLISHED' && (
                    <Link
                      to={`/learn/${article.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-blue-600 hover:underline
                                 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      aria-label={`Preview "${article.title}" (opens in new tab)`}
                    >
                      Preview
                    </Link>
                  )}
                  <button
                    onClick={() => openEdit(article)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50
                               focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    aria-label={`Edit "${article.title}"`}
                  >
                    <Edit2 size={15} aria-hidden="true" />
                  </button>
                  <button
                    onClick={() => handleDelete(article)}
                    disabled={deleting === article.id}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50
                               focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600
                               disabled:opacity-40"
                    aria-label={`Delete "${article.title}"`}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
