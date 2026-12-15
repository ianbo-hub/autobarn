import Image from 'next/image'

interface PageHeroProps {
  eyebrow?: string
  title: string
  subtitle?: string
  /**
   * Optional background image.
   * Path is relative to /public — e.g. "/images/page-headers/about.jpg"
   * Drop your image in  autobarn/public/images/page-headers/<name>.jpg
   * and pass that path here.
   */
  imageSrc?: string
  imageAlt?: string
  children?: React.ReactNode
}

/**
 * Reusable dark-hero banner used at the top of every page.
 *
 * Without `imageSrc`  → solid #111 background
 * With `imageSrc`     → full-bleed photo, blurred + dark overlay on top,
 *                       text sits above the overlay
 */
export function PageHero({
  eyebrow,
  title,
  subtitle,
  imageSrc,
  imageAlt,
  children,
}: PageHeroProps) {
  return (
    <section className="relative overflow-hidden section page-wrap bg-ink text-cream">
      {/* ── Background image (optional) ─────────────────────── */}
      {imageSrc && (
        <>
          {/* Blurred photo fills the banner */}
          <Image
            src={imageSrc}
            alt={imageAlt ?? ''}
            fill
            priority
            className="object-cover scale-110 blur-[3px]"
          />
          {/* Dark overlay — gives text contrast */}
          <div className="absolute inset-0 bg-ink/65" />
        </>
      )}

      {/* ── Text content — always on top ─────────────────── */}
      <div className="relative">
        {eyebrow && (
          <p className="eyebrow text-grey-600 mb-4">{eyebrow}</p>
        )}
        <h1 className="text-cream max-w-3xl">{title}</h1>
        {subtitle && (
          <p className="text-grey-400 mt-6 max-w-xl text-lg leading-relaxed">
            {subtitle}
          </p>
        )}
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  )
}
