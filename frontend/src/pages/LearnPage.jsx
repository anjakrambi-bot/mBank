import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Clock } from 'lucide-react'
import api from '../services/api'
import Loader from '../components/ui/Loader'

function formatDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

const LIMIT = 12

export default function LearnPage() {
  const [articles, setArticles] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    setError(null)

    api
      .get('/api/content', { params: { skip: page * LIMIT, limit: LIMIT } })
      .then(({ data }) => {
        if (cancelled) return
        setArticles(data.articles)
        setTotal(data.total)
        setStatus('success')
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.response?.data?.detail ?? 'Failed to load articles.')
        setStatus('error')
      })

    return () => { cancelled = true }
  }, [page])

  const totalPages = Math.ceil(total / LIMIT)

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Back to dashboard"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-blue-600" aria-hidden="true" />
            <h1 className="text-lg font-bold text-slate-900">Financial Education</h1>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10" aria-labelledby="learn-heading">
        <div className="mb-8">
          <h2 id="learn-heading" className="text-2xl font-bold text-slate-900">
            Learn &amp; Grow
          </h2>
          <p className="text-slate-500 mt-1">
            Articles, guides, and videos to help you manage your money better.
          </p>
        </div>

        {status === 'loading' && <Loader />}

        {status === 'error' && (
          <p role="alert" className="text-red-600 text-sm">{error}</p>
        )}

        {status === 'success' && articles.length === 0 && (
          <div className="text-center py-20">
            <BookOpen size={40} className="text-slate-300 mx-auto mb-4" aria-hidden="true" />
            <p className="text-slate-500">No articles published yet. Check back soon.</p>
          </div>
        )}

        {status === 'success' && articles.length > 0 && (
          <>
            <ul
              className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
              aria-label="Article list"
            >
              {articles.map((article) => (
                <li key={article.id}>
                  <Link
                    to={`/learn/${article.slug}`}
                    className="flex flex-col h-full rounded-2xl border border-slate-200 bg-white overflow-hidden
                               hover:border-blue-300 hover:shadow-md transition-all
                               focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                    aria-label={`Read article: ${article.title}`}
                  >
                    {/* Cover image */}
                    {article.cover_stored_name ? (
                      <div className="h-44 bg-slate-100 overflow-hidden flex-shrink-0">
                        <img
                          src={`/api/content/media/${article.cover_stored_name}`}
                          alt=""
                          aria-hidden="true"
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    ) : (
                      <div
                        className="h-44 bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center flex-shrink-0"
                        aria-hidden="true"
                      >
                        <BookOpen size={36} className="text-blue-300" />
                      </div>
                    )}

                    <div className="flex flex-col flex-1 p-4">
                      <p className="text-xs font-medium text-blue-600 uppercase tracking-wide mb-1">
                        Article
                      </p>
                      <h3 className="text-sm font-semibold text-slate-900 line-clamp-2 mb-2">
                        {article.title}
                      </h3>
                      {article.summary && (
                        <p className="text-xs text-slate-500 line-clamp-3 flex-1">
                          {article.summary}
                        </p>
                      )}
                      <div className="flex items-center gap-1 mt-3 text-xs text-slate-400">
                        <Clock size={12} aria-hidden="true" />
                        <span>{formatDate(article.published_at || article.created_at)}</span>
                        <span className="mx-1">·</span>
                        <span>{article.author_name}</span>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {totalPages > 1 && (
              <nav className="flex items-center justify-between mt-10" aria-label="Pagination">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200
                             text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed
                             focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  aria-label="Previous page"
                >
                  <ArrowLeft size={14} aria-hidden="true" /> Previous
                </button>
                <span className="text-xs text-slate-500">
                  Page {page + 1} of {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200
                             text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed
                             focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  aria-label="Next page"
                >
                  Next <ArrowRight size={14} aria-hidden="true" />
                </button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  )
}
