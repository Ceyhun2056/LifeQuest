import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import spark from '../assets/pixel-icon-spark.svg'
import willowTrail from '../assets/original-pixel-artwork-willow-trail.svg'
import './auth.css'

type FieldName = 'email' | 'password' | 'confirmation'
type Errors = Partial<Record<FieldName, string>>

function PasswordField({ name, label, autoComplete, error }: {
  name: 'password' | 'confirmation'
  label: string
  autoComplete: 'current-password' | 'new-password'
  error?: string
}) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="auth-field">
      <label htmlFor={name}>{label}</label>
      <div className="auth-password">
        <input id={name} name={name} type={visible ? 'text' : 'password'}
          placeholder={name === 'confirmation' ? 'Re-enter your password' : 'Enter your password'}
          autoComplete={autoComplete} required aria-invalid={Boolean(error)}
          aria-describedby={error ? `${name}-error` : undefined} />
        <button type="button" className="auth-toggle" aria-controls={name}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          onClick={() => setVisible((previous) => !previous)}>
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      {error && <p className="auth-field-error" id={`${name}-error`}>{error}</p>}
    </div>
  )
}

export function AuthScreen({ registration = false }: { registration?: boolean }) {
  const [errors, setErrors] = useState<Errors>({})
  const [status, setStatus] = useState<'idle' | 'pending' | 'preview'>('idle')

  useEffect(() => {
    if (status !== 'pending') return
    const timer = window.setTimeout(() => setStatus('preview'), 450)
    return () => window.clearTimeout(timer)
  }, [status])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status === 'pending') return
    const form = event.currentTarget
    const values = new FormData(form)
    const email = form.elements.namedItem('email') as HTMLInputElement
    const password = String(values.get('password') ?? '')
    const nextErrors: Errors = {}

    if (!email.validity.valid) nextErrors.email = 'Enter a valid email address.'
    if (!password) nextErrors.password = 'Enter your password.'
    if (registration) {
      const confirmation = values.get('confirmation')
      if (!confirmation) nextErrors.confirmation = 'Confirm your password.'
      else if (confirmation !== password) nextErrors.confirmation = 'Passwords don’t match.'
    }

    setErrors(nextErrors)
    const firstInvalid = Object.keys(nextErrors)[0]
    if (firstInvalid) {
      setStatus('idle')
      const field = form.elements.namedItem(firstInvalid)
      if (field instanceof HTMLInputElement) field.focus()
      return
    }

    form.reset()
    setStatus('pending')
  }

  const title = registration ? 'Create account' : 'Sign in'
  const pending = status === 'pending'

  return (
    <main className="auth-layout">
      <aside className="auth-scenic" aria-label="LifeQuest welcome">
        <Link to="/" className="brand">
          <span className="emblem"><img src={spark} alt="" /></span>LifeQuest
        </Link>
        <p className="auth-tagline">Plan goals.<br />Complete quests.</p>
        <p className="auth-intro">Build questlines, earn XP, and track what you finish.</p>
        <figure className="auth-scene">
          <img src={willowTrail} alt="Trailkeeper and a companion walking along Willow Trail" />
          <figcaption>Willow Trail</figcaption>
        </figure>
      </aside>
      <section className="auth-content" aria-labelledby="auth-title">
        <div className="panel auth-card">
          <h1 id="auth-title">{title}</h1>
          <p className="auth-description">{registration ? 'Set up your LifeQuest account.' : 'Pick up where you left off.'}</p>
          <form noValidate onSubmit={submit} aria-busy={pending}>
            <fieldset disabled={pending}>
              <div className="auth-field">
                <label htmlFor="email">Email</label>
                <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com"
                  required aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'email-error' : undefined} />
                {errors.email && <p className="auth-field-error" id="email-error">{errors.email}</p>}
              </div>
              <PasswordField name="password" label="Password" autoComplete={registration ? 'new-password' : 'current-password'} error={errors.password} />
              {registration && <PasswordField name="confirmation" label="Confirm password" autoComplete="new-password" error={errors.confirmation} />}
              <button type="submit" className="button button-primary">
                {pending ? (registration ? 'Submitting…' : 'Signing in…') : title}
              </button>
            </fieldset>
            {status === 'preview' && <p className="auth-feedback" role="status">Form preview complete. Account services will be connected in a later update.</p>}
          </form>
          <Link className="auth-switch" to={registration ? '/sign-in' : '/register'}>
            {registration ? 'Already have an account? Sign in' : 'New to LifeQuest? Create an account'}
          </Link>
        </div>
      </section>
    </main>
  )
}
