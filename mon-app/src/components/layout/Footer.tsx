import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import logo from '../../assets/images/logo-footer.svg'
import shopIcon from '../../assets/icons/boutique.svg'
import hoursIcon from '../../assets/icons/horaires.svg'
import phoneIcon from '../../assets/icons/telephone.svg'
import emailIcon from '../../assets/icons/email.svg'
import train from '../../assets/images/train.svg'
import plane from '../../assets/images/avion.svg'
import rocket from '../../assets/images/fusee.svg'
import toy from '../../assets/images/jouet.svg'
import dinosaur from '../../assets/images/dinosaure.svg'
import { publicPaths } from './publicNavigation'
import { shopContact } from './shopContact'

interface FooterProps {
  newsletter?: ReactNode
}

export default function Footer({ newsletter }: FooterProps) {
  return (
    <footer className="public-footer">
      <div className="public-footer__inner">
        <div className="public-footer__about">
          <img src={logo} alt="Baby GO" width="71" height="44" />
          <p>
            <span>L’alternative bienveillante, circulaire et économique pour équiper</span>{' '}
            <span>vos tout-petits à Bruxelles sans encombrement ni compromis sur</span>{' '}
            <span>la sécurité.</span>
          </p>
          <address id="contact" tabIndex={-1}>
            <ul>
              <li><img src={shopIcon} alt="" /><span>Boutique &amp; Atelier : {shopContact.address}</span></li>
              <li><img src={hoursIcon} alt="" /><span>{shopContact.hours}</span></li>
              <li><img src={phoneIcon} alt="" /><a href={shopContact.tel}>{shopContact.phone}</a></li>
              <li><img src={emailIcon} alt="" /><a href={`mailto:${shopContact.email}`}>{shopContact.email}</a></li>
            </ul>
          </address>
        </div>
        <nav className="public-footer__resources" aria-labelledby="public-resources-title">
          <h2 id="public-resources-title">Ressources</h2>
          <ul>
            <li><NavLink to={publicPaths.faq}>FAQ</NavLink></li>
            <li><NavLink to={publicPaths.fonctionnement}>Comment ça marche</NavLink></li>
            <li><NavLink to={publicPaths.securite}>Confiance et Sécurité</NavLink></li>
            <li><NavLink to={publicPaths.contact}>Nous contacter</NavLink></li>
          </ul>
        </nav>
        <section className="public-footer__newsletter" aria-labelledby="public-newsletter-title">
          <h2 id="public-newsletter-title">Newsletter</h2>
          <p>Soyez les premiers à découvrir nos offres exclusives et nos promotions spéciales !</p>
          {newsletter ?? (
            <fieldset className="public-footer__newsletter-preview" disabled aria-label="Inscription à la newsletter">
              <input type="email" aria-label="Votre adresse e-mail" placeholder="votre.email@domaine.com" />
              <button type="button">S’inscrire</button>
            </fieldset>
          )}
        </section>
        <div className="public-footer__toys" aria-hidden="true">
          <img className="public-footer__train" src={train} alt="" />
          <img className="public-footer__plane" src={plane} alt="" />
          <img className="public-footer__rocket" src={rocket} alt="" />
          <img className="public-footer__toy" src={toy} alt="" />
          <img className="public-footer__dinosaur" src={dinosaur} alt="" />
        </div>
      </div>
    </footer>
  )
}
