import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react'

const MotionDiv = motion.div

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

export default function ImageLightbox({ open, src, alt, onClose }) {
  const [scale, setScale] = useState(1)

  const canShow = useMemo(() => open && src, [open, src])

  useEffect(() => {
    if (!canShow) return

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.()
      }
      if (event.key === '+' || event.key === '=') {
        setScale((current) => clamp(current + 0.15, 1, 4))
      }
      if (event.key === '-') {
        setScale((current) => clamp(current - 0.15, 1, 4))
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [canShow, onClose])

  const handleWheel = (event) => {
    event.preventDefault()
    setScale((current) => clamp(current + (event.deltaY < 0 ? 0.12 : -0.12), 1, 4))
  }

  return (
    <AnimatePresence>
      {canShow && (
        <MotionDiv
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"
          onClick={onClose}
        >
          <MotionDiv
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            className="relative w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text">{alt || 'Image preview'}</p>
                <p className="text-xs text-text-muted">Scroll to zoom, Esc to close</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setScale((current) => clamp(current - 0.15, 1, 4))}
                  className="rounded-xl border border-border p-2 text-text-secondary hover:bg-surface-hover"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setScale(1)}
                  className="rounded-xl border border-border p-2 text-text-secondary hover:bg-surface-hover"
                  aria-label="Reset zoom"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setScale((current) => clamp(current + 0.15, 1, 4))}
                  className="rounded-xl border border-border p-2 text-text-secondary hover:bg-surface-hover"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-border p-2 text-text-secondary hover:bg-surface-hover"
                  aria-label="Close image preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              className="flex max-h-[80vh] items-center justify-center overflow-auto bg-black/90 p-4"
              onWheel={handleWheel}
            >
              <img
                src={src}
                alt={alt || 'Preview image'}
                className="max-h-[72vh] max-w-full select-none rounded-2xl object-contain shadow-2xl"
                style={{ transform: `scale(${scale})`, transformOrigin: 'center center' }}
                draggable={false}
              />
            </div>
          </MotionDiv>
        </MotionDiv>
      )}
    </AnimatePresence>
  )
}