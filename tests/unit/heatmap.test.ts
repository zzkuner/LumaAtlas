import { expect, it } from 'vitest'
import { Heatmap } from '../../app/components/ui/CalendarHeatmap/Heatmap'

it('allocates enough columns for the partial weeks on both ends of the calendar', () => {
  const map = new Heatmap(new Date(2026, 11, 14), [], 1, new Date(2025, 11, 13))
  expect(map.weekCount).toBe(map.calendar.length)
  expect(map.calendar.at(-1)?.some((day) => day.date.getDate() === 14)).toBe(
    true,
  )
})
