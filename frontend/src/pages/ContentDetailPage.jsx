import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpen, Clock, Images } from 'lucide-react'
import api from '../services/api'
import Loader from '../components/ui/Loader'

function formatDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function embedUrl(rawUrl) {
  if (!rawUrl) return null
  // YouTube: watch?v= or youtu.be/
  const ytMatch =
    rawUrl.match(/youtube\.com\/watch\?v=([^&]+)/) ||
    rawUrl.match(/youtu\.be\/([^?]+)/)
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`
  // Vimeo: vimeo.com/123456
  const vimeoMatch = rawUrl.match(/vimeo\.com\/(\d+)/)
  if (vimeoMatch) return `https://player.vimeo.com/video/${vimeoMatch[1]}`
  return null
}

export default function ContentDetailPage() {
  const { slug } = useParams()
  const [article, setArticle] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    setError(null)

    api
      .get(`/api/content/${slug}`)
      .then(({ data }) => {
        if (cancelled) return
        setArticle(data)
        setStatus('success')
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.response?.data?.detail ?? 'Article not found.')
        setStatus('error')
      })

    return () => { cancelled = true }
  }, [slug])

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <Link
            to="/learn"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Back to articles"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-blue-600" aria-hidden="true" />
            <span className="text-sm font-medium text-slate-600">Financial Education</span>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        {status === 'loading' && <Loader />}

        {status === 'error' && (
          <div className="text-center py-20">
            <p role="alert" className="text-red-600 text-sm mb-4">{error}</p>
            <Link to="/learn" className="text-blue-600 text-sm hover:underline">
              Back to articles
            </Link>
          </div>
        )}

        {status === 'success' && article && (
          <article aria-labelledby="article-title">
            {/* Cover image */}
            {article.cover_stored_name && (
              <div className="rounded-2xl overflow-hidden mb-8 max-h-96">
                <img
                  src={`/api/content/media/${article.cover_stored_name}`}
                  alt={`Cover image for ${article.title}`}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Title + meta */}
            <h1
              id="article-title"
              className="text-3xl font-bold text-slate-900 leading-tight mb-3"
            >
              {article.title}
            </h1>
            <div className="flex items-center gap-2 text-sm text-slate-400 mb-6">
              <Clock size={14} aria-hidden="true" />
              <time dateTime={article.published_at || article.created_at}>
                {formatDate(article.published_at || article.created_at)}
              </time>
              <span aria-hidden="true">·</span>
              <span>By {article.author_name}</span>
            </div>

            {article.summary && (
              <p className="text-base text-slate-600 font-medium mb-6 pb-6 border-b border-slate-100 leading-relaxed">
                {article.summary}
              </p>
            )}

            {/* Body text */}
            <div
              className="prose prose-slate max-w-none mb-10 text-slate-700 leading-relaxed"
              style={{ whiteSpace: 'pre-wrap' }}
            >
              {article.body}
            </div>

            {/* Embedded video (YouTube / Vimeo) */}
            {article.video_url && embedUrl(article.video_url) && (
              <section aria-labelledby="video-heading" className="mb-10">
                <h2 id="video-heading" className="text-lg font-semibold text-slate-800 mb-3">
                  Video
                </h2>
                <div className="relative pb-[56.25%] h-0 rounded-xl overflow-hidden shadow">
                  <iframe
                    title="Article video"
                    src={embedUrl(article.video_url)}
                    className="absolute inset-0 w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </section>
            )}

            {/* Uploaded video */}
            {article.video_stored_name && (
              <section aria-labelledby="video-upload-heading" className="mb-10">
                <h2 id="video-upload-heading" className="text-lg font-semibold text-slate-800 mb-3">
                  Video
                </h2>
                {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                <video
                  controls
                  className="w-full rounded-xl shadow"
                  src={`/api/content/media/${article.video_stored_name}`}
                >
                  Your browser does not support HTML5 video.
                </video>
              </section>
            )}

            {/* Gallery */}
            {article.gallery_stored_names?.length > 0 && (
              <section aria-labelledby="gallery-heading" className="mb-10">
                <h2
                  id="gallery-heading"
                  className="flex items-center gap-2 text-lg font-semibold text-slate-800 mb-4"
                >
                  <Images size={18} aria-hidden="true" />
                  Gallery
                </h2>
                <ul
                  className="grid grid-cols-2 sm:grid-cols-3 gap-3"
                  aria-label="Article gallery images"
                >
                  {article.gallery_stored_names.map((name, i) => (
                    <li key={name} className="rounded-xl overflow-hidden aspect-square bg-slate-100">
                      <img
                        src={`/api/content/media/${name}`}
                        alt={`Gallery image ${i + 1}`}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Back link */}
            <div className="pt-6 border-t border-slate-100">
              <Link
                to="/learn"
                className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline
                           focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                Back to all articles
              </Link>
            </div>
          </article>
        )}
      </main>
    </div>
  )
}
