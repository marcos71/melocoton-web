import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ExplainerCard } from './ExplainerCard'

describe('ExplainerCard', () => {
  it('renders the heading at the requested level and names the section by it', () => {
    render(<ExplainerCard title="Qué cambia" items={['Uno']} headingLevel={3} />)
    expect(screen.getByRole('heading', { level: 3, name: 'Qué cambia' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Qué cambia' })).toBeInTheDocument()
  })

  it('defaults to an h2', () => {
    render(<ExplainerCard title="Título" items={['Uno']} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Título' })).toBeInTheDocument()
  })

  it('renders the items as list items in order, as plain text', () => {
    render(<ExplainerCard title="Título" items={['Primero', 'Segundo <b>x</b>']} />)
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual(['Primero', 'Segundo <b>x</b>'])
  })
})
