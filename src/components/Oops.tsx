import { Component, type ReactNode } from 'react'

/** When a screen breaks: a way back instead of a blank page. */
export class Oops extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <div className="reader-msg">
        <h1>Er ging iets mis</h1>
        <p>Wat jullie gebouwd hebben is bewaard.</p>
        <button className="btn pri big" onClick={() => location.reload()}>Opnieuw openen</button>
      </div>
    )
  }
}
