import { useState } from 'react'

export default function Profile({ profile, update }) {
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  function submit(event) {
    event.preventDefault()
    if (!name.trim()) return setMessage('Introdu numele pe care vrei să îl folosești.')
    update(current => ({ ...current, profile: name.trim() }))
    setMessage('')
  }

  return <div className="stack profile-page">
    <header className="tight"><h1>Cont demo</h1><p className="muted">Personalizează profilul salvat în acest browser.</p></header>
    {profile ? <section className="card group">
      <h2>{profile}</h2>
      <p>Poți continua să simulezi tranzacții din Piață.</p>
      <a href="#/piata" className="primary">Mergi în Piață</a>
      <button className="secondary" onClick={() => { update(current => ({ ...current, profile: null })); setName('') }}>Ieși din profil</button>
    </section> : <form className="card group" onSubmit={submit} noValidate>
      <label>Numele tău<input className="control" autoComplete="nickname" value={name} onChange={event => setName(event.target.value)} maxLength={60} /></label>
      <button className="primary">Salvează profilul demo</button>
      {message && <p className="notice" role="alert">{message}</p>}
    </form>}
  </div>
}
