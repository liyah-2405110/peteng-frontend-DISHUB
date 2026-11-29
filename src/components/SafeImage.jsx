
import { useState } from 'react'

function SafeImage({ src, alt, className = '', fallback = 'Foto tidak tersedia' }) {
  const [failedSource, setFailedSource] = useState('')

  const imageSrc = src?.startsWith('/9j/')
    ? `data:image/jpeg;base64,${src}`
    : src

  const failed = !src || failedSource === src

  if (failed) {
    return (
      <div
        className={`safe-image-fallback ${className}`}
        role="img"
        aria-label={alt}
      >
        {fallback}
      </div>
    )
  }

  return (
    <img
      className={className}
      src={imageSrc}
      alt={alt}
      onError={() => setFailedSource(src)}
    />
  )
}

export default SafeImage
