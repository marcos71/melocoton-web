import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ViewTabs } from './ViewTabs'

const OPTIONS = [
  { value: 'payments', label: 'Pagos registrados' },
  { value: 'students', label: 'Quién adeuda' },
] as const

function Harness({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState<'payments' | 'students'>('payments')
  return (
    <ViewTabs
      label="Listas de pagos"
      options={[...OPTIONS]}
      value={value}
      onChange={(next) => {
        onChange(next)
        setValue(next)
      }}
    >
      <p>Contenido de {value}</p>
    </ViewTabs>
  )
}

describe('ViewTabs', () => {
  it('DI138_isATablistWithTheSelectedTabAndItsPanel', () => {
    render(<Harness onChange={() => undefined} />)

    expect(screen.getByRole('tablist', { name: 'Listas de pagos' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pagos registrados' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Quién adeuda' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Contenido de payments')
  })

  it('DI138_clickingATabCallsOnChangeAndShowsItsPanel', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await userEvent.click(screen.getByRole('tab', { name: 'Quién adeuda' }))

    expect(onChange).toHaveBeenCalledWith('students')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Contenido de students')
  })

  it('DI138_arrowKeysMoveBetweenTabs', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    screen.getByRole('tab', { name: 'Pagos registrados' }).focus()

    await userEvent.keyboard('{ArrowRight}')

    expect(onChange).toHaveBeenCalledWith('students')
    expect(screen.getByRole('tab', { name: 'Quién adeuda' })).toHaveAttribute('aria-selected', 'true')
  })
})
