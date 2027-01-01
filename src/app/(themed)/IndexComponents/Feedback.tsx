import { ArrowUpRight, MessageCircle } from 'lucide-react'
import { FEEDBACK_FORM_URL } from '@/lib/site'

/** A small closing strip: the page gives visitors what they came for before asking for feedback. */
export default function Feedback() {
  return (
    <section className="home-feedback-section" aria-labelledby="feedback-title">
      <div className="home-feedback aero-panel">
        <span className="feedback-icon" aria-hidden="true"><MessageCircle size={22} strokeWidth={1.8} /></span>
        <div className="feedback-copy">
          <h2 id="feedback-title">Your voice makes a difference</h2>
          <p>Suggest a verse, share an idea, or tell us what we could do better.</p>
        </div>
        <a href={FEEDBACK_FORM_URL} target="_blank" rel="noopener noreferrer" className="aero-button aero-button-secondary">
          Share feedback <ArrowUpRight size={18} aria-hidden="true" />
          <span className="sr-only">(opens our feedback form in a new tab)</span>
        </a>
      </div>
    </section>
  )
}
