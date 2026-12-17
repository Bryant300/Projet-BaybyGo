import { useState } from 'react'
import HeroSection from './components/HeroSection'
import LocationSteps from './components/LocationSteps'
import FeaturedProducts from './components/FeaturedProducts'
import Testimonials from './components/Testimonials'
import HomeFaq from './components/HomeFaq'
import './HomePage.css'

export default function HomePage() {
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')

  return (
    <div className="home-page">
      <HeroSection start={start} end={end} onStart={setStart} onEnd={setEnd} />
      <LocationSteps />
      <FeaturedProducts start={start} end={end} />
      <Testimonials />
      <HomeFaq />
    </div>
  )
}
