import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { Lesson } from '../api/lessons'
import { apiLesson } from '../test/slots'
import { LessonCalendar } from './LessonCalendar'

// Friday 20 Nov 2026, 12:00 in the workshop; the calendar covers up to Thursday 17 Dec.
const NOW = new Date('2026-11-20T15:00:00Z')
const TODAY = '2026-11-20'

function thursday(date: string, overrides: Parameters<typeof apiLesson>[2] & { closable?: boolean } = {}): Lesson {
  const { closable = true, ...rest } = overrides
  return { ...apiLesson(3, date, { dayOfWeek: 4, startTime: '18:00', endTime: '20:00', ...rest }), closable }
}

const lessons = [
  thursday('2026-11-26'),
  thursday('2026-12-03', { closed: true, closable: false }),
  thursday('2026-12-10', { closable: false }),
  thursday('2026-11-20', { dayOfWeek: 5, startTime: '10:00', started: true, closable: false }),
]

function Calendar({ onSelect = () => {} }: { onSelect?: (date: string) => void }) {
  const [selected, setSelected] = useState<string | null>(null)
  return (
    <LessonCalendar
      lessons={lessons}
      today={TODAY}
      now={NOW}
      selected={selected}
      onSelect={(date) => {
        setSelected(date)
        onSelect(date)
      }}
    />
  )
}

describe('LessonCalendar', () => {
  it('DI234_theCaptionSaysTheRangeOfFourWeeks', () => {
    render(<Calendar />)

    expect(screen.getByText('Del 20 de noviembre al 17 de diciembre')).toBeInTheDocument()
  })

  it('DI234_theWeekStartsOnMondayAndTheMonthShowsOnTheFirstDayAndDayOne', () => {
    render(<Calendar />)

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'L',
      'M',
      'X',
      'J',
      'V',
      'S',
      'D',
    ])
    expect(screen.getByText('20 nov')).toBeInTheDocument()
    expect(screen.getByText('1 dic')).toBeInTheDocument()
  })

  it('CU19_onlyTheClosableDaysAreButtonsWithTheirDateAndTime', () => {
    render(<Calendar />)

    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Jueves 26 de noviembre, 18:00' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('DI224_closedStartedAndUnavailableDaysAreNotButtonsAndSayWhy', () => {
    render(<Calendar />)

    expect(screen.getByText('Jueves 3 de diciembre, Cerrada')).toBeInTheDocument()
    expect(screen.getByText('Viernes 20 de noviembre, Ya empezó')).toBeInTheDocument()
    expect(screen.getByText('Jueves 10 de diciembre, No disponible')).toBeInTheDocument()
    expect(screen.getByText('Cerrada')).toBeInTheDocument()
    expect(screen.getByText('Ya empezó')).toBeInTheDocument()
    expect(screen.getByText('No disponible')).toBeInTheDocument()
  })

  it('CU19_daysOutsideTheWindowAndNonLessonDaysAreNotButtons', () => {
    render(<Calendar />)
    const rows = screen.getAllByRole('row')
    // The header and five weeks; the first one has empty cells before today.
    expect(rows).toHaveLength(6)
    expect(within(rows[1] as HTMLElement).queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByText('21')).toBeInTheDocument()
  })

  it('CU19_tappingADayChoosesItAndItShowsElegida', async () => {
    const onSelect = vi.fn()
    render(<Calendar onSelect={onSelect} />)

    await userEvent.click(screen.getByRole('button', { name: 'Jueves 26 de noviembre, 18:00' }))

    expect(onSelect).toHaveBeenCalledWith('2026-11-26')
    const chosen = screen.getByRole('button', { name: 'Jueves 26 de noviembre, 18:00' })
    expect(chosen).toHaveAttribute('aria-pressed', 'true')
    expect(chosen).toHaveTextContent('Elegida')
  })

  it('CU19_withNothingToCloseItSaysSo', () => {
    render(<LessonCalendar lessons={[]} today={TODAY} now={NOW} selected={null} onSelect={() => {}} />)

    expect(screen.getByText('No hay clases para cerrar en las próximas 4 semanas.')).toBeInTheDocument()
  })
})
