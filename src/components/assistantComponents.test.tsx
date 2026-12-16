import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { IdeaList } from './IdeaList'
import { SegmentedRadio } from './SegmentedRadio'

describe('IdeaList', () => {
  it('CP29_ideaTextIsPlainText', () => {
    const { container } = render(
      <IdeaList
        headingLevel={3}
        ideas={[
          { title: '<script>alert(1)</script>', description: '**negrita** y <b>x</b>', technique: 'COIL' },
        ]}
      />,
    )

    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('<script>alert(1)</script>')
    expect(screen.getByText('**negrita** y <b>x</b>')).toBeInTheDocument()
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('b')).toBeNull()
    expect(screen.getByText('Chorizitos')).toBeInTheDocument()
  })

  it('RF65_twoEqualIdeasRenderTwoCardsWithoutKeyWarnings', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const idea = { title: 'Taza', description: 'Una taza.', technique: 'COIL' } as const
    render(<IdeaList headingLevel={3} ideas={[idea, idea]} />)

    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(2)
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
  })
})

function Harness() {
  const [value, setValue] = useState(3)
  return <SegmentedRadio legend="Cantidad de ideas" values={[1, 2, 3, 4, 5]} value={value} onChange={setValue} />
}

describe('SegmentedRadio', () => {
  it('RF65_countCanBePickedWithTheKeyboard', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const group = screen.getByRole('group', { name: 'Cantidad de ideas' })
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '3' })).toBeChecked()

    await user.tab()
    await user.keyboard('{ArrowRight}')

    expect(screen.getByRole('radio', { name: '4' })).toBeChecked()
  })
})
