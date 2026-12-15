/**
 * scripts/seed-vehicles.mjs
 *
 * Populates AutoBarn's Sanity dataset with 27 vehicles, real photos pulled
 * from Wikipedia/Wikimedia Commons, and full specs/descriptions.
 *
 * HOW TO RUN:
 *   1. Make sure you are in the autobarn project root
 *   2. node scripts/seed-vehicles.mjs
 *
 * Requires Node 18+ (uses built-in fetch). The script reads SANITY_API_TOKEN,
 * NEXT_PUBLIC_SANITY_PROJECT_ID, and NEXT_PUBLIC_SANITY_DATASET from .env.local.
 *
 * Safe to re-run — it checks for existing slugs and skips duplicates.
 */

import { createClient } from '@sanity/client'
import { readFileSync, createWriteStream, mkdirSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import https from 'https'
import http from 'http'
import os from 'os'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')

// ─── Load .env.local ──────────────────────────────────────────
function loadEnv(filePath) {
  try {
    const content = readFileSync(filePath, 'utf8')
    const env = {}
    for (const line of content.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx < 0) continue
      const key = trimmed.slice(0, eqIdx).trim()
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '')
      if (key) env[key] = val
    }
    return env
  } catch {
    return {}
  }
}

const env = { ...process.env, ...loadEnv(resolve(ROOT, '.env.local')) }

const PROJECT_ID = env.NEXT_PUBLIC_SANITY_PROJECT_ID
const DATASET    = env.NEXT_PUBLIC_SANITY_DATASET || 'production'
const API_VER    = env.NEXT_PUBLIC_SANITY_API_VERSION || '2024-01-01'
const TOKEN      = env.SANITY_API_TOKEN

if (!PROJECT_ID || PROJECT_ID === 'your-project-id') {
  console.error('❌  NEXT_PUBLIC_SANITY_PROJECT_ID is not set in .env.local')
  process.exit(1)
}
if (!TOKEN || TOKEN === 'your-write-token') {
  console.error('❌  SANITY_API_TOKEN is not set in .env.local')
  process.exit(1)
}

const client = createClient({
  projectId:  PROJECT_ID,
  dataset:    DATASET,
  apiVersion: API_VER,
  token:      TOKEN,
  useCdn:     false,
})

console.log(`\n🔧  Sanity project: ${PROJECT_ID} / ${DATASET}\n`)

// ─── Helpers ──────────────────────────────────────────────────

function slugify(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

/** Follow redirects and fetch a URL as a Buffer. */
const sleep = ms => new Promise(r => setTimeout(r, ms))

/** Retry on throttling (429) and server errors, with growing pauses. */
async function download(url, tries = 5) {
  for (let i = 0; ; i++) {
    try {
      return await downloadOnce(url)
    } catch (err) {
      const retryable = /HTTP (429|5\d\d)/.test(err.message) || err.code === 'ECONNRESET'
      if (!retryable || i >= tries - 1) throw err
      await sleep(2000 * (i + 1))
    }
  }
}

async function downloadOnce(url, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http
    protocol.get(url, { headers: { 'User-Agent': 'AutoBarnSeed/1.0 (https://autobarn-preview.vercel.app; dealership website setup script)' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && maxRedirects > 0) {
        const next = res.headers.location.startsWith('http')
          ? res.headers.location
          : new URL(res.headers.location, url).href
        res.resume()
        downloadOnce(next, maxRedirects - 1).then(resolve).catch(reject)
        return
      }
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(`HTTP ${res.statusCode} for ${url}`))
        return
      }
      const chunks = []
      res.on('data', c => chunks.push(c))
      res.on('end', () => resolve(Buffer.concat(chunks)))
      res.on('error', reject)
    }).on('error', reject)
  })
}

/** Fetch the best thumbnail from Wikipedia for a search title. */
async function wikiImageUrl(pageTitle) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(pageTitle)}&prop=pageimages&format=json&pithumbsize=960&redirects=1`
  try {
    const buf = await download(url)
    const json = JSON.parse(buf.toString())
    const pages = json?.query?.pages ?? {}
    const page = Object.values(pages)[0]
    return page?.thumbnail?.source ?? null
  } catch (err) {
    console.warn(`    ⚠️  Wikipedia lookup failed for "${pageTitle}": ${err.message}`)
    return null
  }
}

/** Search Wikipedia for article titles matching a query. */
async function wikiSearchTitles(query) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3&format=json`
  try {
    const json = JSON.parse((await download(url)).toString())
    return (json?.query?.search ?? []).map(r => r.title)
  } catch {
    return []
  }
}

/** Search Wikimedia Commons for a JPEG photo. */
async function commonsImageUrl(query) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|mime&iiurlwidth=960&format=json`
  try {
    const json = JSON.parse((await download(url)).toString())
    const pages = Object.values(json?.query?.pages ?? {})
    const hit = pages.find(p => p.imageinfo?.[0]?.mime === 'image/jpeg' && p.imageinfo[0].thumburl)
    return hit?.imageinfo?.[0]?.thumburl ?? null
  } catch {
    return null
  }
}

/** Try several sources until one returns an image URL. */
async function findImageUrl(v) {
  const name = `${v.make} ${v.model}`
  let u = await wikiImageUrl(v.wikiSearch)
  if (u) return u
  u = await wikiImageUrl(name)
  if (u) return u
  for (const title of await wikiSearchTitles(`${name} car`)) {
    u = await wikiImageUrl(title)
    if (u) return u
  }
  u = await commonsImageUrl(`${name} ${v.year}`)
  if (u) return u
  return await commonsImageUrl(name)
}

/** Find, download and upload a photo; return a Sanity image field or null. */
async function getImageRef(v, slug) {
  console.log(`    🌐  Looking for a photo of ${v.make} ${v.model}…`)
  const imgUrl = await findImageUrl(v)
  if (!imgUrl) {
    console.warn(`    ⚠️  No image found for ${v.make} ${v.model}`)
    return null
  }
  console.log(`    ⬆️  Uploading image…`)
  const assetId = await uploadFromUrl(imgUrl, slug)
  if (!assetId) return null
  console.log(`    ✅  Image uploaded (${assetId})`)
  return { _type: 'image', asset: { _type: 'reference', _ref: assetId }, alt: `${v.make} ${v.model} ${v.year}` }
}

/** Upload an image URL to Sanity and return the asset _id. */
async function uploadFromUrl(imageUrl, label) {
  try {
    const buf = await download(imageUrl)
    const asset = await client.assets.upload('image', buf, {
      filename: `${slugify(label)}.jpg`,
      contentType: 'image/jpeg',
    })
    return asset._id
  } catch (err) {
    console.warn(`    ⚠️  Image upload failed for "${label}": ${err.message}`)
    return null
  }
}

// ─── Vehicle data ─────────────────────────────────────────────

const VEHICLES = [
  {
    make: 'Toyota', model: 'Harrier', year: 2020, price: 4_200_000, mileage: 38_000,
    fuel: 'hybrid', transmission: 'automatic', colour: 'Pearl White', colourHex: '#F5F5F0',
    status: 'available', badge: 'featured',
    description: 'The Toyota Harrier is the pinnacle of Japanese luxury crossovers. This 2020 model combines an elegant exterior with a lavish interior featuring premium leather seats, a panoramic sunroof, and a 9-inch touchscreen infotainment system. The hybrid powertrain delivers exceptional fuel efficiency without compromising performance, with a combined output of 218 horsepower. A flawless highway companion and city showstopper.',
    features: ['Panoramic Sunroof', 'JBL Premium Audio', 'Wireless Phone Charging', 'Toyota Safety Sense', 'Digital Display Instrument Cluster', 'Power Tailgate', 'Heated & Ventilated Seats', 'Head-Up Display'],
    wikiSearch: 'Toyota Harrier (XU80)',
  },
  {
    make: 'Mitsubishi', model: 'Pajero', year: 2019, price: 3_800_000, mileage: 55_000,
    fuel: 'diesel', transmission: 'automatic', colour: 'Graphite Grey', colourHex: '#5A5A5A',
    status: 'available', badge: null,
    description: 'A legendary off-road icon, the Mitsubishi Pajero combines rugged capability with refined comfort. Powered by a 3.2L turbodiesel engine producing 190 hp, this 2019 model features Mitsubishi\'s Super Select 4WD system that seamlessly transitions between 2WD, 4WD-High, and 4WD-Low. The spacious 7-seat interior is finished in premium materials befitting its top-tier status.',
    features: ['Super Select 4WD', '3.2L Turbodiesel Engine', '7-Seat Capacity', 'Rockford Fosgate Audio', 'Multi-View Camera', 'Electric Terrain Control', 'Cross-Traffic Alert', 'Active Stability Control'],
    wikiSearch: 'Mitsubishi Pajero',
  },
  {
    make: 'Honda', model: 'Fit Shuttle Hybrid', year: 2018, price: 1_850_000, mileage: 62_000,
    fuel: 'hybrid', transmission: 'automatic', colour: 'Brilliant Sporty Blue', colourHex: '#3A6BA5',
    status: 'available', badge: null,
    description: 'The Honda Fit Shuttle Hybrid is the ideal family companion — practical, fuel-efficient, and surprisingly spacious. Its hybrid system delivers exceptional economy of up to 25 km/L, while Honda\'s innovative Magic Seat system transforms the cabin into a versatile cargo carrier. Perfect for Nairobi\'s daily commute with low running costs.',
    features: ['Honda Hybrid System', 'Magic Seat Configuration', 'Honda Sensing Safety Suite', 'Rear Camera', 'Bluetooth Audio', 'Eco Assist System', 'Electric Power Steering', 'Smart Entry'],
    wikiSearch: 'Honda Fit Shuttle',
  },
  {
    make: 'Toyota', model: 'RAV4 Adventure', year: 2021, price: 5_200_000, mileage: 28_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Cavalry Blue', colourHex: '#2E4A6B',
    status: 'available', badge: 'new_arrival',
    description: 'The Toyota RAV4 Adventure is built for those who refuse to compromise between everyday versatility and weekend adventure. The Adventure grade adds a distinctive styling package, all-terrain capability through Toyota\'s AWD-i system, and exclusive interior accoutrements. The 2.5L Dynamic Force engine delivers 203 hp with responsive performance.',
    features: ['AWD-i System', '2.5L Dynamic Force Engine', 'Adventure Grade Styling', 'Toyota Safety Sense 2.0', '8-inch Touchscreen', 'Apple CarPlay & Android Auto', 'Multi-Terrain Monitor', 'Adventure Mode Drive Mode'],
    wikiSearch: 'Toyota RAV4 (XA50)',
  },
  {
    make: 'Toyota', model: 'Land Cruiser Prado', year: 2020, price: 9_500_000, mileage: 42_000,
    fuel: 'diesel', transmission: 'automatic', colour: 'Attitude Black', colourHex: '#1A1A1A',
    status: 'available', badge: 'featured',
    description: 'The Toyota Land Cruiser Prado is East Africa\'s most trusted and capable SUV. This 2020 2.8L GD-6 turbodiesel model epitomises refined off-road luxury, boasting Kinetic Dynamic Suspension System, Multi-Terrain Select, and Crawl Control. The sumptuous 7-seat interior features Nappa leather trim, a 9-inch Display Audio system, and all the technology you\'d expect from Toyota\'s flagship leisure vehicle.',
    features: ['2.8L GD-6 Turbodiesel', 'Kinetic Dynamic Suspension', 'Multi-Terrain Select', 'Crawl Control', 'Nappa Leather Interior', '7 Seats', 'Toyota Safety Sense', 'Panoramic Roof'],
    wikiSearch: 'Toyota Land Cruiser Prado (J150)',
  },
  {
    make: 'Toyota', model: 'Hilux', year: 2021, price: 4_800_000, mileage: 35_000,
    fuel: 'diesel', transmission: 'manual', colour: 'Super White', colourHex: '#F5F5F5',
    status: 'available', badge: null,
    description: 'The Toyota Hilux is the unstoppable backbone of Kenyan business and adventure. This 2021 2.8L GD-6 manual model delivers the legendary toughness and reliability that has made it the best-selling pickup in Kenya. With a payload capacity of 1 tonne and best-in-class 3.5-tonne towing capacity, it handles whatever the job demands.',
    features: ['2.8L GD-6 Turbodiesel', '1-Tonne Payload Capacity', '3.5-Tonne Tow Rating', 'Rear Diff Lock', 'Toyota Safety Sense', 'Reversing Camera', 'Multi-Terrain Monitor', 'Terrain Select'],
    wikiSearch: 'Toyota Hilux (eighth generation)',
  },
  {
    make: 'Subaru', model: 'Forester', year: 2019, price: 2_900_000, mileage: 51_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Crystal Black Silica', colourHex: '#1A1A1A',
    status: 'available', badge: null,
    description: 'The Subaru Forester blends the practicality of an SUV with the driving dynamics of a car. Its 2.5L BOXER engine and Subaru Symmetrical All-Wheel Drive provide confident grip in all conditions, while the EyeSight driver assistance system adds an extra layer of safety. The XC grade features aggressive body cladding, skid plates, and 220mm ground clearance.',
    features: ['2.5L BOXER Engine', 'Symmetrical AWD', 'EyeSight Driver Assist', 'X-Mode Off-Road', 'StarLink Infotainment', 'Reverse Auto Braking', '220mm Ground Clearance', 'DriverFocus Distraction Monitoring'],
    wikiSearch: 'Subaru Forester (SK)',
  },
  {
    make: 'Mercedes-Benz', model: 'B180', year: 2018, price: 3_200_000, mileage: 48_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Polar White', colourHex: '#F5F5F0',
    status: 'available', badge: null,
    description: 'The Mercedes-Benz B180 brings three-pointed star prestige to the compact MPV segment. Its turbocharged 1.3L engine delivers spirited performance while keeping running costs impressively low. The cabin is a showcase of Mercedes quality with a 7-inch touchscreen, MBUX voice control, and meticulous attention to material quality throughout.',
    features: ['1.3L Turbo Engine', 'MBUX Infotainment', 'MULTIBEAM LED Headlights', 'Active Lane Keeping Assist', 'Attention Assist', 'Keyless Entry', 'Panoramic Sliding Sunroof', 'Heated Front Seats'],
    wikiSearch: 'Mercedes-Benz B-Class (W247)',
  },
  {
    make: 'Toyota', model: 'Hilux GR Sport', year: 2022, price: 6_500_000, mileage: 18_000,
    fuel: 'diesel', transmission: 'automatic', colour: 'Oxide Bronze', colourHex: '#8B5E3C',
    status: 'available', badge: 'new_arrival',
    description: 'The Toyota Hilux GR Sport is the pinnacle of performance pickup trucks — a collaboration between Gazoo Racing and Toyota\'s truck division. It features a specially tuned suspension, Jaos skid plates, GR Sport leather interior, and the proven 2.8L GD-6 turbodiesel now producing 204 hp. The GR logo appears throughout the interior, reminding you this isn\'t just any Hilux.',
    features: ['GR-Tuned Suspension', '204hp 2.8L GD-6', 'Jaos Skid Plates', 'GR Sport Leather Interior', '18" GR Alloy Wheels', 'Sport-Tuned Steering', 'GR Front Grille', 'Bi-tone Exterior'],
    wikiSearch: 'Toyota Hilux GR Sport',
  },
  {
    make: 'Toyota', model: 'Sienta', year: 2019, price: 1_950_000, mileage: 55_000,
    fuel: 'hybrid', transmission: 'automatic', colour: 'Bright Silver', colourHex: '#C0C0C0',
    status: 'available', badge: null,
    description: 'The Toyota Sienta Hybrid is the perfect family MPV for Nairobi life. Its sliding rear doors make school run drop-offs effortless, while the 7-seat layout accommodates the whole family. The hybrid system returns an outstanding 25 km/L fuel economy, making it one of the most affordable vehicles to run in its class.',
    features: ['Toyota Hybrid System', '7-Seat Sliding Door Configuration', '25 km/L Economy', 'Toyota Safety Sense', 'Display Audio with CarPlay', 'Double Sliding Rear Doors', 'Smart Entry', 'Pre-collision System'],
    wikiSearch: 'Toyota Sienta (NHP170)',
  },
  {
    make: 'Toyota', model: 'Vitz', year: 2017, price: 1_100_000, mileage: 72_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Red', colourHex: '#CC2222',
    status: 'available', badge: null,
    description: "Toyota's best-selling city car in Japan, the Vitz (known globally as the Yaris) is the ideal car for navigating Nairobi's busy streets. The 1.3L engine offers frugal fuel consumption, while the compact dimensions make parking effortless. Reliability is a given with the Toyota badge.",
    features: ['1.3L VVT-i Engine', 'Toyota VSC Stability Control', 'Keyless Entry', 'Rear Camera', 'Bluetooth Audio', 'Steering Mounted Controls', 'Multi-Information Display', 'Smart Start'],
    wikiSearch: 'Toyota Vitz',
  },
  {
    make: 'Toyota', model: 'Probox', year: 2018, price: 850_000, mileage: 95_000,
    fuel: 'petrol', transmission: 'manual', colour: 'Silver Metallic', colourHex: '#B0B0B0',
    status: 'available', badge: null,
    description: "The Toyota Probox is Kenya's workhorse — built for business and built to last. This practical wagon combines exceptional cargo capacity, bulletproof Toyota reliability, and outstanding fuel efficiency in one practical package. The flat folding rear seats create a genuinely usable load area, while the high door sills handle everything Kenyan roads throw at it.",
    features: ['1.5L 1NZ Engine', 'Flat-Fold Rear Seats', 'Side Door Storage', 'ABS Brakes', 'Keyless Entry', 'Fuel Computer', 'High Ground Clearance', 'Durable Commercial Grade Trim'],
    wikiSearch: 'Toyota Probox',
  },
  {
    make: 'Toyota', model: 'Raize', year: 2021, price: 2_400_000, mileage: 32_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Platinum White Pearl', colourHex: '#F5F5F0',
    status: 'available', badge: 'new_arrival',
    description: "The Toyota Raize is Toyota's feisty subcompact SUV that punches well above its weight. The 1.0L turbocharged engine produces a surprising 98 hp while delivering exceptional economy. Inside, a 9-inch touchscreen and thoughtful storage solutions make it ideal for urban drivers who want SUV practicality in a compact package.",
    features: ['1.0L Turbo Engine', '9-inch Touchscreen', 'Toyota Safety Sense', 'Wireless Charging', 'Apple CarPlay', '17" Alloy Wheels', 'Panoramic Sunroof', 'Digital Instrument Cluster'],
    wikiSearch: 'Toyota Raize',
  },
  {
    make: 'Lexus', model: 'RX300 F-Sport', year: 2020, price: 7_800_000, mileage: 29_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Graphite Black Glass Flake', colourHex: '#1A1A1A',
    status: 'available', badge: 'featured',
    description: "The Lexus RX300 F-Sport is the definitive premium SUV — where extraordinary craftsmanship meets exhilarating performance. The F-Sport specification adds an exclusive mesh spindle grille, sport-tuned suspension, Flicker-Free LFA-inspired instrument cluster, and F-Sport badging throughout. Lexus's legendary reliability means you get German-brand prestige without the running costs.",
    features: ['2.0L Turbo Engine', 'F-Sport Chassis Tuning', 'Mark Levinson 15-Speaker Audio', 'Lexus Safety System+', 'Panoramic View Monitor', 'Heads-Up Display', 'Remote Touch Interface', 'F-Sport Interior Package'],
    wikiSearch: 'Lexus RX (fourth generation)',
  },
  {
    make: 'Nissan', model: 'Note e-Power', year: 2019, price: 1_350_000, mileage: 61_000,
    fuel: 'hybrid', transmission: 'automatic', colour: 'Brilliant Silver Metallic', colourHex: '#C8C8C8',
    status: 'available', badge: null,
    description: "The Nissan Note e-Power is a game-changer — it drives like an EV but refuels like a conventional car. The revolutionary e-Power system uses a petrol engine exclusively to generate electricity for the electric motor, delivering instant torque and seamless acceleration. With fuel economy of around 29 km/L, it's one of the most efficient vehicles money can buy.",
    features: ['e-Power Hybrid System', '29 km/L Fuel Economy', 'One-Pedal Driving', 'ProPilot Driver Assist', 'Around View Monitor', '8-inch TouchDisplay', 'Intelligent Emergency Braking', 'Lane Departure Warning'],
    wikiSearch: 'Nissan Note e-POWER',
  },
  {
    make: 'Porsche', model: 'Cayenne', year: 2019, price: 12_000_000, mileage: 38_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Jet Black Metallic', colourHex: '#1A1A1A',
    status: 'available', badge: 'special',
    description: 'The Porsche Cayenne is the original performance SUV — an achievement that continues to define the segment. This 2019 third-generation model (E3) features the 3.0L turbocharged V6 producing 340 hp, enabling a 0-100 km/h sprint of just 6.2 seconds. The aluminium multi-link suspension, Porsche Traction Management, and optional air suspension make this the most driver-focused luxury SUV available.',
    features: ['3.0L Turbocharged V6 (340hp)', 'Porsche Traction Management', 'Porsche Connect', 'Bose Surround Sound', 'Air Suspension', 'Night Vision Assistant', '21-inch Cayenne Sport Wheels', 'Panoramic Roof System'],
    wikiSearch: 'Porsche Cayenne (E3)',
  },
  {
    make: 'Daihatsu', model: 'Rocky', year: 2021, price: 2_100_000, mileage: 28_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Sandy Beige Crystal', colourHex: '#D4B896',
    status: 'available', badge: 'new_arrival',
    description: 'The Daihatsu Rocky brings genuine SUV capability to the compact car segment. Its 1.0L turbocharged DOHC engine uses DNCA combustion technology for the perfect blend of power and economy. The Smart Assist III safety package, smart panoramic sunroof, and stylish interior make it a compelling alternative to the mainstream compact SUV crowd.',
    features: ['1.0L Turbo DOHC Engine', 'Smart Assist III Safety', 'Panoramic Sunroof', 'Uphill Assist Control', 'Push Start', 'Keyless Entry', 'Smart Phone Integration', '17-inch Alloy Wheels'],
    wikiSearch: 'Daihatsu Rocky (A200)',
  },
  {
    make: 'Toyota', model: 'Allion', year: 2018, price: 1_750_000, mileage: 68_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'White Pearl Crystal Shine', colourHex: '#F0F0EB',
    status: 'available', badge: null,
    description: 'The Toyota Allion is the smart choice for discerning executives and families who prioritise comfort, quality, and reliability above all else. The spacious cabin is notably quiet, with excellent insulation from road and engine noise. The 1.8L engine and electronically controlled automatic transmission deliver smooth, effortless progress around the city.',
    features: ['1.8L 2ZR Engine', 'Smart Entry & Start', 'Automatic Climate Control', 'JDM Exclusive Toyota Touch Display', 'Rear Camera', 'VSC + TRC', 'Electric Folding Mirrors', 'Optitron Instrument Display'],
    wikiSearch: 'Toyota Allion (T260)',
  },
  {
    make: 'Honda', model: 'Vezel RS', year: 2021, price: 3_100_000, mileage: 24_000,
    fuel: 'hybrid', transmission: 'automatic', colour: 'Premium Sunlight White Pearl', colourHex: '#F5F5F0',
    status: 'available', badge: 'new_arrival',
    description: "The Honda Vezel RS is the sportiest and most advanced crossover in Honda's lineup. The RS grade adds a sport-tuned suspension, blacked-out roof, RS badging, and exclusive interior trim. Honda's i-MMD hybrid system makes it one of the quickest and most fuel-efficient vehicles in its class, while Honda SENSING adds comprehensive safety technology.",
    features: ['Honda i-MMD Hybrid', 'RS Sport Suspension', 'Black Panoramic Roof', 'Honda SENSING', 'Wireless Apple CarPlay', '9-inch Touchscreen', 'EV Priority Mode', 'Traffic Jam Assist'],
    wikiSearch: 'Honda Vezel (second generation)',
  },
  {
    make: 'Toyota', model: 'Fielder', year: 2017, price: 1_100_000, mileage: 78_000,
    fuel: 'petrol', transmission: 'manual', colour: 'Blue Metallic', colourHex: '#2A5080',
    status: 'available', badge: null,
    description: "The Toyota Corolla Fielder is a Kenyan favourite for good reason — it combines the unmatched reliability of the Corolla platform with the practicality of a station wagon. The spacious load area makes it ideal for families and small businesses alike, while the refined 1.5L engine and comfortable ride quality make even long journeys enjoyable.",
    features: ['1.5L 1NZ Engine', 'Large Load Area', 'ABS with EBD', 'VSC Stability Control', 'Toyota Smart Entry', 'Rear Camera', 'Bluetooth Audio', 'Fuel Computer'],
    wikiSearch: 'Toyota Corolla Fielder',
  },
  {
    make: 'Toyota', model: 'Voxy', year: 2019, price: 2_650_000, mileage: 55_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Black', colourHex: '#1A1A1A',
    status: 'available', badge: null,
    description: "The Toyota Voxy is the premium people carrier that families upgrade to when they've outgrown an ordinary car. Its bold exterior styling, sliding rear doors, and genuinely flexible 7-seat interior make it the star of the school run. The 2.0L 3ZR engine delivers adequate performance, while fuel economy is kept in check by the CVT transmission.",
    features: ['2.0L 3ZR Engine', 'Sliding Rear Doors', '7-Seat Layout', 'Power Tailgate', 'Toyota Safety Sense', '10-inch Display Audio', 'Rear View Camera', 'Captain Seat Option'],
    wikiSearch: 'Toyota Voxy (R80)',
  },
  {
    make: 'Toyota', model: 'Succeed', year: 2016, price: 850_000, mileage: 112_000,
    fuel: 'petrol', transmission: 'manual', colour: 'Silver Metallic', colourHex: '#B8B8B8',
    status: 'available', badge: null,
    description: "The Toyota Probox Succeed is the commercial vehicle of choice for businesses across Kenya. With a boxy, maximally practical body that prioritises cargo space above all else, the Succeed can carry up to 350kg of load in its flat, easy-to-load cargo area. Toyota reliability means minimal running costs and years of trouble-free service.",
    features: ['1.5L Engine', 'Commercial Grade Durability', 'Flat-Fold Rear Seats', '350kg Load Capacity', 'ABS Brakes', 'Side Door Storage Pockets', 'Roof Rack Compatible', 'High Ground Clearance'],
    wikiSearch: 'Toyota Succeed',
  },
  {
    make: 'Toyota', model: 'Passo', year: 2018, price: 950_000, mileage: 68_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Coral Crystal Shine', colourHex: '#E8907A',
    status: 'available', badge: null,
    description: 'The Toyota Passo (Daihatsu Boon/Sirion in other markets) is the perfect first car or city runabout. Developed jointly by Toyota and Daihatsu, it offers the driving ease of an automatic transmission, Toyota reliability, and an impressively spacious interior for its tiny exterior dimensions. Available in cheerful two-tone colour options.',
    features: ['1.0L DOHC Engine', 'Two-Tone Exterior', 'Toyota Smart Assist Safety', 'CVT Transmission', 'Smart Display Audio', 'Rear Camera', 'Fuel Economy Display', 'Compact Parking-Friendly Size'],
    wikiSearch: 'Toyota Passo',
  },
  {
    make: 'Audi', model: 'A3 Sportback', year: 2019, price: 3_400_000, mileage: 44_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Floret Silver Metallic', colourHex: '#B0ACA8',
    status: 'available', badge: null,
    description: "The Audi A3 Sportback represents the finest in German compact premium motoring. The 1.4L TFSI engine and smooth 7-speed S tronic dual-clutch transmission make for an engaging yet refined drive. The virtual cockpit digital instrument cluster, MMI infotainment system, and impeccable material quality justify the premium over mainstream alternatives.",
    features: ['1.4L TFSI Engine', 'S tronic 7-Speed DCT', 'Audi Virtual Cockpit', 'MMI Navigation', 'Audi Pre Sense', 'Matrix LED Headlights', 'B&O Sound System', 'Wireless Phone Charging'],
    wikiSearch: 'Audi A3 (8V)',
  },
  {
    make: 'Nissan', model: 'NV200', year: 2018, price: 1_600_000, mileage: 88_000,
    fuel: 'petrol', transmission: 'manual', colour: 'Pearl White', colourHex: '#F5F5F0',
    status: 'available', badge: null,
    description: "The Nissan NV200 is the go-to panel van for businesses needing maximum cargo versatility. With its flat, unobstructed load floor measuring 2.59m in length, sliding side doors on both sides, and load capacity of up to 770kg, it handles deliveries, logistics, and commercial work with ease.",
    features: ['1.6L HR16 Engine', '2.59m Load Floor', 'Dual Sliding Side Doors', '770kg Payload', 'Rear Barn Doors', 'ABS + EBD', 'Bulkhead Partition', 'Tie-Down Points'],
    wikiSearch: 'Nissan NV200',
  },
  {
    make: 'BMW', model: 'X3 xDrive20i', year: 2019, price: 5_800_000, mileage: 41_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Mineral White Metallic', colourHex: '#F0EDE8',
    status: 'available', badge: 'featured',
    description: "The BMW X3 xDrive20i is the benchmark SAV — the vehicle that defined the premium mid-size SUV segment. This G01 generation features BMW's trademark kidney grille evolution, an outstanding 2.0L B48 TwinPower Turbo engine, Steptronic 8-speed transmission, and xDrive intelligent all-wheel drive. The Live Cockpit Professional system and unmatched driver dynamics make it compelling.",
    features: ['2.0L B48 TwinPower Turbo', 'xDrive AWD System', 'Live Cockpit Professional', 'BMW Intelligent Personal Assistant', 'Harman Kardon Audio', 'Panoramic Sunroof', 'Driving Assistant Professional', 'BMW Digital Key'],
    wikiSearch: 'BMW X3 (G01)',
  },
  {
    make: 'Mazda', model: 'CX-8', year: 2020, price: 5_500_000, mileage: 36_000,
    fuel: 'petrol', transmission: 'automatic', colour: 'Soul Red Crystal', colourHex: '#CC2211',
    status: 'available', badge: 'featured',
    description: "The Mazda CX-8 is Mazda's flagship 3-row SUV, designed for families who refuse to settle. Built on Mazda's KODO Soul of Motion design language and Skyactiv Technology, it delivers a perfect balance of driving dynamics, fuel efficiency, and premium aesthetics. The cabin features genuine leather upholstery, Mazda Connect infotainment, and seating for 6 or 7 adults in genuine comfort.",
    features: ['2.5L Skyactiv-G Engine', 'i-Activ AWD', '3-Row 7-Seat Layout', 'Mazda Connect', 'Bose 12-Speaker Audio', 'Mazda Radar Cruise Control', 'Traffic Sign Recognition', 'Nappa Leather Captain Seats'],
    wikiSearch: 'Mazda CX-8',
  },
]

// ─── Main ─────────────────────────────────────────────────────

// Optional: node scripts/seed-vehicles.mjs --reimage=all
//           node scripts/seed-vehicles.mjs --reimage=succeed,passo
// Re-fetches and replaces the photo for matching cars.
const reimageArg = process.argv.find(a => a.startsWith('--reimage='))?.split('=')[1] ?? ''
const reimageList = reimageArg.toLowerCase().split(',').map(s => s.trim()).filter(Boolean)
const wantsReimage = v =>
  reimageList.includes('all') ||
  reimageList.some(t => `${v.make} ${v.model}`.toLowerCase().includes(t))

async function main() {
  // Fetch existing slugs so we don't duplicate
  console.log('Checking for existing vehicles in Sanity…')
  const existing = await client.fetch(
    `*[_type == "vehicle"]{_id, "slug": slug.current, "hasImage": count(images) > 0}`
  )
  const existingBySlug = new Map(existing.map(e => [e.slug, e]))
  console.log(`Found ${existingBySlug.size} existing vehicles.\n`)

  let created = 0
  let skipped = 0
  let patched = 0
  const stillMissing = []

  for (const v of VEHICLES) {
    const slug = slugify(`${v.make}-${v.model}-${v.year}`)

    const found = existingBySlug.get(slug)
    if (found) {
      if (found.hasImage && !wantsReimage(v)) {
        console.log(`⏭  Skipping (already exists): ${v.make} ${v.model} ${v.year}`)
        skipped++
        continue
      }
      console.log(`🖼  Adding missing photo: ${v.make} ${v.model} ${v.year}`)
      const ref = await getImageRef(v, slug)
      if (ref) {
        await client.patch(found._id).set({ images: [ref] }).commit()
        console.log(`    ✅  Photo added\n`)
        patched++
      } else {
        console.log('')
        stillMissing.push(`${v.make} ${v.model}`)
      }
      await sleep(1500)
      continue
    }

    console.log(`🚗  Creating: ${v.make} ${v.model} ${v.year}`)

    // 1. Find and upload a photo
    const imageRef = await getImageRef(v, slug)
    if (!imageRef) stillMissing.push(`${v.make} ${v.model}`)

    // 2. Build document
    const doc = {
      _type:        'vehicle',
      slug:         { _type: 'slug', current: slug },
      make:         v.make,
      model:        v.model,
      year:         v.year,
      price:        v.price,
      mileage:      v.mileage,
      fuel:         v.fuel,
      transmission: v.transmission,
      colour:       v.colour,
      colourHex:    v.colourHex,
      status:       v.status,
      ...(v.badge ? { badge: v.badge } : {}),
      description:  v.description,
      features:     v.features,
      images:       imageRef ? [imageRef] : [],
    }

    // 3. Create in Sanity
    try {
      const result = await client.create(doc)
      console.log(`    ✅  Created: ${result._id}\n`)
      created++
    } catch (err) {
      console.error(`    ❌  Failed to create ${v.make} ${v.model}: ${err.message}\n`)
    }

    // Brief pause to avoid rate limiting
    await sleep(1500)
  }

  console.log(`\n${'─'.repeat(50)}`)
  console.log(`✅  Done! Created: ${created}  |  Photos added: ${patched}  |  Skipped (existing): ${skipped}`)
  if (stillMissing.length) {
    console.log(`\n⚠️  Still no photo for: ${stillMissing.join(', ')}`)
    console.log(`   Add these in Sanity (open the vehicle → Images → upload) or re-run later.`)
  }
  console.log(`\nNext: deploy your Next.js site — the vehicles will appear on the homepage.`)
  console.log(`Tip: If any images are missing, re-run the script — it will skip existing vehicles.\n`)
}

main().catch(err => {
  console.error('\n❌  Fatal error:', err)
  process.exit(1)
})
