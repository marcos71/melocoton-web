import { attendanceLabel, type AttendanceStatus } from '../lib/attendance'
import { StatusBadge } from './StatusBadge'

/** The attendance of a booking as a word only (DI-104). */
export function AttendanceTag({ status }: { status: AttendanceStatus }) {
  return <StatusBadge>{attendanceLabel(status)}</StatusBadge>
}
