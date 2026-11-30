import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import spark from '../assets/pixel-icon-spark.svg'
import willowTrail from '../assets/original-pixel-artwork-willow-trail.svg'
import { AccountApiError, registerAccount, signIn, type AccountSession } from './accountApi'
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

export function AuthScreen({ registration = false, onSignIn }: {
  registration?: boolean
  onSignIn: (session: AccountSession) => void
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const registered = !registration && location.state?.registered === true
  const [errors, setErrors] = useState<Errors>({})
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState('')
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    setFailure('')
    const form = event.currentTarget
    const values = new FormData(form)
    const email = form.elements.namedItem('email') as HTMLInputElement
    const password = String(values.get('password') ?? '')
    const nextErrors: Errors = {}

    if (!email.validity.valid) nextErrors.email = 'Enter a valid email address.'
    if (!password) nextErrors.password = 'Enter your password.'
    else if (registration && Array.from(password).length < 15) {
      nextErrors.password = 'Use at least 15 characters.'
    } else if (Array.from(password).length > 128) {
      nextErrors.password = 'Use at most 128 characters.'
    }
    if (registration) {
      const confirmation = values.get('confirmation')
      if (!confirmation) nextErrors.confirmation = 'Confirm your password.'
      else if (confirmation !== password) nextErrors.confirmation = 'Passwords don’t match.'
    }

    setErrors(nextErrors)
    const firstInvalid = Object.keys(nextErrors)[0]
    if (firstInvalid) {
      const field = form.elements.namedItem(firstInvalid)
      if (field instanceof HTMLInputElement) field.focus()
      return
    }

    const controller = new AbortController()
    request.current = controller
    setPending(true)
    try {
      const credentials = { email: email.value, password }
      if (registration) {
        await registerAccount(credentials, controller.signal)
        if (controller.signal.aborted) return
        navigate('/sign-in', { replace: true, state: { registered: true } })
      } else {
        const session = await signIn(credentials, controller.signal)
        if (controller.signal.aborted) return
        onSignIn(session)
        const next = location.state?.from
        navigate(typeof next === 'string' && /^\/(?![\\/])/.test(next) ? next : '/', { replace: true })
      }
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof AccountApiError && error.status === 401) {
        setFailure('Email or password is incorrect.')
      } else if (error instanceof AccountApiError && error.status === 409) {
        setFailure('An account already exists for this email.')
      } else if (error instanceof AccountApiError && error.status === 422) {
        setFailure('Check the email and password and try again.')
      } else {
        setFailure('Account services are unavailable. Try again in a moment.')
      }
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  const title = registration ? 'Create account' : 'Sign in'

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
          {registered && <p className="auth-feedback" role="status">Account created. You can sign in now.</p>}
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
            {failure && <p className="auth-feedback auth-error" role="alert">{failure}</p>}
          </form>
          <Link className="auth-switch" to={registration ? '/sign-in' : '/register'}>
            {registration ? 'Already have an account? Sign in' : 'New to LifeQuest? Create an account'}
          </Link>
        </div>
      </section>
    </main>
  )
}
