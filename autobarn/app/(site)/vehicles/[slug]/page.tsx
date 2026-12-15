import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { sanityFetch } from '@/lib/sanity/client'
import { vehicleBySlugQuery } from '@/lib/sanity/queries'
import { formatPrice, formatMileage } from '@/lib/utils'
import type { Vehicle } from '@/types'

export const revalidate = 60

type Props = { params: { slug: string } }

const PHONE_DISPLAY = '0712 420 000'
const PHONE_TEL     = '+254712420000'
const WHATSAPP      = '254712420000'

async function getVehicle(slug: string): Promise<Vehicle | null> {
  try {
    return await sanityFetch<Vehicle | null>({
      query:      vehicleBySlugQuery,
      params:     { slug },
      tags:       ['vehicles'],
      revalidate: 60,
    })
  } catch {
    return null
  }
}

const cap = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '—')

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await getVehicle(params.slug)
  if (!v) return { title: 'Vehicle not found' }

  const name = `${v.year} ${v.make} ${v.model}`
  const image = v.images?.[0]?.url
  return {
    title: name,
    description:
      v.description?.slice(0, 155) ??
      `${name} for sale at AutoBarn, Nairobi. ${formatPrice(v.price)}.`,
    openGraph: image ? { images: [{ url: image }] } : undefined,
  }
}

export default async function VehiclePage({ params }: Props) {
  const v = await getVehicle(params.slug)
  if (!v) notFound()

  const name    = `${v.year} ${v.make} ${v.model}`
  const images  = (v.images ?? []).filter(i => i?.url)
  const hero    = images[0]
  const rest    = images.slice(1)
  const enquire = `/contact?vehicle=${encodeURIComponent(name)}`
  const waText  = encodeURIComponent(`Hi AutoBarn, I'm interested in the ${name}. Is it still available?`)

  const specs: [string, string][] = [
    ['Year',         String(v.year)],
    ['Mileage',      formatMileage(v.mileage)],
    ['Fuel',         cap(v.fuelType)],
    ['Transmission', cap(v.transmission)],
    ['Colour',       v.colour ?? '—'],
    ['Make',         v.make],
  ]

  return (
    <section className="section page-wrap">
      <Link href="/#catalogue" className="mono-label text-grey-600 hover:text-red transition-colors">
        ← All vehicles
      </Link>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-10 lg:gap-16 items-start">
        {/* ── Gallery ── */}
        <div className="min-w-0">
          <div className="relative aspect-[16/10] bg-grey-100 border border-rule overflow-hidden">
            {hero ? (
              <Image
                src={hero.url}
                alt={hero.alt ?? name}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 60vw"
                className="object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <p className="mono-label text-grey-400">Photos coming soon</p>
              </div>
            )}
          </div>

          {rest.length > 0 && (
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {rest.map((img, i) => (
                <div key={img._key ?? i} className="relative aspect-[16/10] bg-grey-100 border border-rule overflow-hidden">
                  <Image
                    src={img.url}
                    alt={img.alt ?? `${name} photo ${i + 2}`}
                    fill
                    sizes="(max-width: 640px) 50vw, 20vw"
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Details ── */}
        <div className="min-w-0 lg:sticky lg:top-28">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <p className="eyebrow !mb-0">{v.year} · {v.make}</p>
            {v.status === 'sold'         && <span className="badge badge-ink">Sold</span>}
            {v.status === 'reserved'     && <span className="badge badge-cream">Reserved</span>}
            {v.status === 'coming_soon'  && <span className="badge badge-cream">Coming soon</span>}
            {v.status === 'available' && v.badge === 'new_arrival' && <span className="badge badge-red">New arrival</span>}
          </div>

          <h1 className="mb-4 !text-4xl md:!text-5xl">{v.make} {v.model}</h1>
          <p className="font-display text-3xl font-bold text-ink mb-8">{formatPrice(v.price)}</p>

          <div className="flex flex-col gap-3 mb-10">
            <Link href={enquire} className="btn btn-red w-full">Enquire about this car</Link>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a href={`tel:${PHONE_TEL}`} className="btn btn-secondary w-full">Call {PHONE_DISPLAY}</a>
              <a
                href={`https://wa.me/${WHATSAPP}?text=${waText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary w-full"
              >
                WhatsApp
              </a>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-px bg-rule border border-rule">
            {specs.map(([label, value]) => (
              <div key={label} className="bg-cream p-4">
                <dt className="mono-label text-grey-400 mb-1">{label}</dt>
                <dd className="font-display font-bold uppercase tracking-tight">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {(v.description || (v.features && v.features.length > 0)) && (
        <div className="mt-16 grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-10 lg:gap-16 border-t border-rule pt-12">
          {v.description && (
            <div className="min-w-0">
              <p className="eyebrow">About this car</p>
              <p className="text-grey-600 leading-relaxed max-w-prose">{v.description}</p>
            </div>
          )}

          {v.features && v.features.length > 0 && (
            <div className="min-w-0">
              <p className="eyebrow">Features</p>
              <ul role="list" className="flex flex-col gap-3 text-sm text-grey-600">
                {v.features.map(f => (
                  <li key={f} className="flex items-start gap-3">
                    <span className="mt-0.5 w-4 h-4 border border-ink flex items-center justify-center shrink-0">
                      <svg viewBox="0 0 12 12" fill="none" className="w-2.5 h-2.5" stroke="currentColor" strokeWidth="2">
                        <path d="M2 6l3 3 5-5" />
                      </svg>
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
