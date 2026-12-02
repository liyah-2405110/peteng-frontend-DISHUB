import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import AuthenticatedImage from './AuthenticatedImage'
import SafeImage from './SafeImage'
import '../css/PhotoLightbox.css'

// Foto bukti dari backend DISHUB memakai path terproteksi /api/dinas/.
// Path lain (base64, blob, URL publik) memakai SafeImage.
function SourceImage({ src, alt, className = '', fallback = 'Foto tidak tersedia' }) {
  const isProtectedPath = typeof src === 'string' && src.startsWith('/api/dinas/')
  if (isProtectedPath) {
    return <AuthenticatedImage src={src} alt={alt} className={className} fallback={fallback} />
  }
  return <SafeImage src={src} alt={alt} className={className} fallback={fallback} />
}

function PhotoLightbox({ image, onClose }) {
  useEffect(() => {
    if (!image) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [image, onClose])

  if (!image) return null

  return createPortal(
    <div
      className="photo-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`Perbesar foto: ${image.alt}`}
      onClick={onClose}
    >
      <button type="button" className="photo-lightbox-close" onClick={onClose} aria-label="Tutup foto">
        ×
      </button>
      <figure className="photo-lightbox-figure" onClick={(event) => event.stopPropagation()}>
        <SourceImage
          src={image.src}
          alt={image.alt}
          className="photo-lightbox-image"
          fallback={image.fallback || 'Foto tidak tersedia'}
        />
        <figcaption>{image.alt}</figcaption>
      </figure>
    </div>,
    document.body,
  )
}

// Foto yang bisa diklik untuk membuka lightbox. Autentikasi tetap memakai
// komponen gambar yang sudah ada.
export function ZoomablePhoto({
  src,
  alt,
  className = '',
  fallback = 'Foto tidak tersedia',
}) {
  const [open, setOpen] = useState(false)

  if (!src) {
    return <p className="photo-empty">{fallback}</p>
  }

  return (
    <>
      <button
        type="button"
        className="photo-zoom-btn"
        onClick={() => setOpen(true)}
        aria-label={`Perbesar ${alt}`}
        title="Klik untuk memperbesar"
      >
        <SourceImage src={src} alt={alt} className={className} fallback={fallback} />
        <span className="photo-zoom-hint" aria-hidden="true">Klik untuk memperbesar</span>
      </button>
      {open && (
        <PhotoLightbox
          image={{ src, alt, fallback }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

export default PhotoLightbox
