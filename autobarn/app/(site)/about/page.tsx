import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHero } from '@/components/ui/PageHero'

export const metadata: Metadata = {
  title: 'About Us',
  description:
    'AutoBarn delivers top-quality car wash and detailing services with eco-friendly products and exceptional customer care.',
}

const FEATURES = [
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-red">
        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" />
        <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
      </svg>
    ),
    title: 'Eco-Friendly Products',
    body: 'We use biodegradable and water-efficient solutions to protect the planet.',
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-red">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    ),
    title: 'Exceptional Service',
    body: 'Our skilled team delivers outstanding results with every wash and detail.',
  },
]

const TIMELINE = [
  {
    year: '2018',
    title: 'The Beginning',
    body: 'In 2018, we started with a vision to provide high-quality, eco-friendly car wash services that combine innovation and sustainability. We focused on using eco-conscious products while delivering top-notch results, setting the foundation for a successful journey ahead.',
  },
  {
    year: '2019',
    title: 'Expanding Our Services',
    body: 'We expanded our offerings to include detailing services, offering customers a more comprehensive solution for car care. This year marked our commitment to innovation, with advanced techniques to achieve the best results.',
  },
  {
    year: '2020',
    title: 'Sustainability Commitment',
    body: 'In 2020, we strengthened our focus on sustainability by incorporating water-saving technologies and biodegradable cleaning products into every service. This milestone solidified our mission to provide outstanding car care while protecting the environment.',
  },
  {
    year: '2024',
    title: 'Continuing Innovation',
    body: 'We embraced cutting-edge technology and expanded our services even further. With new techniques and a focus on continuous improvement, we remain committed to delivering superior service and eco-friendly solutions for every vehicle.',
  },
]

const PERKS = [
  'Tailored training programs for new hires and team leaders',
  'Flexible schedules to fit your lifestyle',
  'Professional development opportunities and certifications',
  'Rewards and recognition programs for outstanding performance',
  'Hands-on experience with industry-leading tools and techniques',
  'Access to eco-friendly, state-of-the-art cleaning systems',
  'Supportive team environment with opportunities for advancement',
  'Competitive pay and flexible work arrangements',
]

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About the Company"
        title="Excellence in every wash with AutoBarn."
        subtitle="We are passionate about delivering top-quality car wash and detailing services to keep your vehicle spotless & protected."
        imageSrc="/images/page-headers/about.jpg"
        imageAlt="AutoBarn"
      />

      {/* Intro + highlights */}
      <section className="section page-wrap border-b border-rule">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-start">
          <p className="text-lg leading-relaxed text-grey-600 max-w-prose">
            With a focus on eco-friendly practices and exceptional customer care, we ensure your car
            always looks its best while helping the environment. Whether you need a quick wash or a
            full detail, we’re here to make your car shine inside and out.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {FEATURES.map(({ icon, title, body }) => (
              <div key={title} className="border border-rule p-6">
                <div className="mb-3">{icon}</div>
                <h3 className="font-display text-lg font-bold uppercase mb-2">{title}</h3>
                <p className="text-sm text-grey-600">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Mission + how we started */}
      <section className="section page-wrap border-b border-rule">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">
          <div>
            <p className="eyebrow">Mission and Values</p>
            <h2 className="mb-6">Care that goes above and beyond.</h2>
            <p className="mb-4 text-grey-600 leading-relaxed">
              We are committed to providing exceptional car wash and detailing services that go above
              and beyond customer expectations. With a strong focus on sustainability, we use
              eco-friendly products and innovative techniques to deliver a thorough and
              environmentally responsible cleaning experience.
            </p>
            <p className="text-grey-600 leading-relaxed">
              Our goal is to ensure that every vehicle not only looks spotless but is also cared for
              with the highest standard of service, giving our customers peace of mind and a car
              that shines like new.
            </p>
          </div>

          <div>
            <p className="eyebrow">How We Started</p>
            <h2 className="mb-6">Passion for cars, and for the planet.</h2>
            <p className="mb-4 text-grey-600 leading-relaxed">
              Our story began with a passion for both exceptional car care and environmental
              sustainability. Recognizing the need for a service that could provide top-quality car
              washes while also being eco-friendly, we set out to create a solution that would meet
              both goals.
            </p>
            <p className="text-grey-600 leading-relaxed">
              We started small, but our dedication to quality and sustainability helped us grow,
              earning the trust of our customers and paving the way for continuous improvement in
              the industry.
            </p>
          </div>
        </div>
      </section>

      {/* History */}
      <section className="section page-wrap border-b border-rule">
        <p className="eyebrow">Our History</p>
        <h2 className="mb-4">Effortless clean, exceptional care.</h2>
        <p className="text-grey-600 mb-12 max-w-lg">
          Our history is a journey of passion for high-quality car care, sustainability, and
          continuous innovation.
        </p>

        <div className="relative border-l border-rule ml-4 max-w-3xl">
          {TIMELINE.map(({ year, title, body }) => (
            <div key={year} className="pl-8 pb-10 relative">
              <div className="absolute -left-[5px] top-1 w-2.5 h-2.5 bg-red rounded-none border-2 border-red" />
              <p className="mono-label text-red mb-1">{year}</p>
              <h3 className="font-display text-xl font-bold uppercase mb-2">{title}</h3>
              <p className="text-grey-600 leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Careers */}
      <section id="careers" className="section page-wrap">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">
          <div>
            <p className="eyebrow">Careers</p>
            <h2 className="mb-6">Careers</h2>
            <p className="mb-4 text-grey-600 leading-relaxed">
              We are a passionate, customer-focused, and innovative company committed to delivering
              excellence.
            </p>
            <p className="mb-4 text-grey-600 leading-relaxed">
              Being a leading provider of premium car care services, we constantly strive to enhance
              our offerings and maintain the highest standards in the industry. We seek individuals
              who are dedicated to exceptional customer service and wish to be part of a team that
              values quality and innovation.
            </p>
            <p className="text-grey-600 leading-relaxed">
              We are proud of our hardworking employees and are always on the lookout for talented
              professionals to join our growing team.
            </p>
          </div>

          <div>
            <h3 className="font-display text-2xl font-bold uppercase mb-4">Want to work with us?</h3>
            <p className="mb-4 text-grey-600 leading-relaxed">
              Our company is always growing, adding new locations and expanding our services to meet
              the needs of our customers. This means we are constantly looking for skilled
              professionals who can grow with us.
            </p>
            <p className="mb-4 text-grey-600 leading-relaxed">
              We provide excellent opportunities for career advancement and personal growth,
              offering all employees the tools and support they need to thrive. At our car wash, we
              prioritize the training and development of our staff through tailored programs. Join
              us and build the career you’ve been dreaming of!
            </p>
            <p className="text-grey-600 leading-relaxed">
              We believe that investing in our team is the key to delivering exceptional service and
              exceeding customer expectations.
            </p>
          </div>
        </div>

        <ul role="list" className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-4 text-sm text-grey-600">
          {PERKS.map(perk => (
            <li key={perk} className="flex items-start gap-3">
              <span className="mt-0.5 w-4 h-4 border border-ink flex items-center justify-center shrink-0">
                <svg viewBox="0 0 12 12" fill="none" className="w-2.5 h-2.5" stroke="currentColor" strokeWidth="2">
                  <path d="M2 6l3 3 5-5" />
                </svg>
              </span>
              {perk}
            </li>
          ))}
        </ul>

        <div className="mt-12">
          <Link href="/contact?subject=careers" className="btn btn-red">
            Apply now
          </Link>
        </div>
      </section>
    </>
  )
}
