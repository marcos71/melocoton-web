import type { ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { RedirectIfAuthenticated, RequireSession } from './auth/guards'
import { useSession } from './auth/session'
import {
  ADMIN_PATHS,
  CALENDAR_PATHS,
  HOME_PATHS,
  MAKEUP_REQUEST_PATHS,
  MY_PIECE_PATHS,
  PAYMENT_PATHS,
  SLOT_PATHS,
  STUDENT_PATHS,
  TEACHER_PATHS,
  TEACHER_PIECE_PATHS,
  WITHDRAWAL_REQUEST_PATHS,
  homePath,
} from './layout/access'
import { AppLayout } from './layout/AppLayout'
import { PublicLayout } from './layout/PublicLayout'
import { TABS_BY_ROLE } from './layout/tabs'
import { AdminScreen } from './screens/AdminScreen'
import { AssistantTeachersScreen } from './screens/AssistantTeachersScreen'
import { CalendarScreen } from './screens/CalendarScreen'
import { CounterProposeScreen } from './screens/CounterProposeScreen'
import { ComingSoonScreen } from './screens/ComingSoonScreen'
import { ForgotPasswordScreen } from './screens/ForgotPasswordScreen'
import { HealthScreen } from './screens/HealthScreen'
import { DeactivateSlotScreen } from './screens/DeactivateSlotScreen'
import { DropInBookingScreen } from './screens/DropInBookingScreen'
import { EditMyPieceScreen } from './screens/EditMyPieceScreen'
import { EditPieceScreen } from './screens/EditPieceScreen'
import { EditSlotScreen } from './screens/EditSlotScreen'
import { EditStudentScreen } from './screens/EditStudentScreen'
import { FixedSlotScreen } from './screens/FixedSlotScreen'
import { HomeScreen } from './screens/HomeScreen'
import { IdeasScreen } from './screens/IdeasScreen'
import { LoginScreen } from './screens/LoginScreen'
import { MakeupRequestScreen } from './screens/MakeupRequestScreen'
import { MyPaymentsScreen } from './screens/MyPaymentsScreen'
import { MyPieceScreen } from './screens/MyPieceScreen'
import { MyPiecesScreen } from './screens/MyPiecesScreen'
import { MyProfileScreen } from './screens/MyProfileScreen'
import { NewAssistantTeacherScreen } from './screens/NewAssistantTeacherScreen'
import { NewMyPieceScreen } from './screens/NewMyPieceScreen'
import { NewPieceScreen } from './screens/NewPieceScreen'
import { NewSlotScreen } from './screens/NewSlotScreen'
import { NewStudentScreen } from './screens/NewStudentScreen'
import { PaymentsScreen } from './screens/PaymentsScreen'
import { PendingScreen } from './screens/PendingScreen'
import { PieceScreen } from './screens/PieceScreen'
import { PiecesScreen } from './screens/PiecesScreen'
import { RequestWithdrawalScreen } from './screens/RequestWithdrawalScreen'
import { RecordPaymentScreen } from './screens/RecordPaymentScreen'
import { RejectMakeupRequestScreen } from './screens/RejectMakeupRequestScreen'
import { RequestMakeupScreen } from './screens/RequestMakeupScreen'
import { SetPasswordScreen } from './screens/SetPasswordScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SlotsScreen } from './screens/SlotsScreen'
import { StudentCalendarScreen } from './screens/StudentCalendarScreen'
import { StudentPaymentsScreen } from './screens/StudentPaymentsScreen'
import { StudentProfileScreen } from './screens/StudentProfileScreen'
import { StudentRequestMakeupScreen } from './screens/StudentRequestMakeupScreen'
import { StudentsScreen } from './screens/StudentsScreen'
import { CloseLessonScreen } from './screens/CloseLessonScreen'
import { TodayScreen } from './screens/TodayScreen'
import { ChangeEnrollmentScreen } from './screens/ChangeEnrollmentScreen'
import { ReactivateStudentScreen } from './screens/ReactivateStudentScreen'
import { WithdrawStudentScreen } from './screens/WithdrawStudentScreen'
import { VoidPieceScreen } from './screens/VoidPieceScreen'
import { WithdrawalRequestScreen } from './screens/WithdrawalRequestScreen'

/** Screens of the lead teacher's settings (RF-02: no other role gets these routes). */
const ADMIN_SCREENS: Record<(typeof ADMIN_PATHS)[number], ReactElement> = {
  '/admin': <AdminScreen />,
  '/admin/assistant-teachers': <AssistantTeachersScreen />,
  '/admin/assistant-teachers/new': <NewAssistantTeacherScreen />,
  '/admin/settings': <SettingsScreen />,
}

/**
 * Screens of the Alumnos tab beyond the list (DI-46, DI-53): the lead teacher only.
 */
const STUDENT_SCREENS: Partial<Record<(typeof STUDENT_PATHS)[number], ReactElement>> = {
  '/students/new': <NewStudentScreen />,
  '/students/:id': <StudentProfileScreen />,
  '/students/:id/edit': <EditStudentScreen />,
  '/students/:id/fixed-slot': <FixedSlotScreen />,
  '/students/:id/drop-in/new': <DropInBookingScreen />,
  '/students/:id/calendar': <StudentCalendarScreen />,
  '/students/:id/makeup': <StudentRequestMakeupScreen />,
  '/students/:id/withdraw': <WithdrawStudentScreen />,
  '/students/:id/reactivate': <ReactivateStudentScreen />,
  '/students/:id/enrollment': <ChangeEnrollmentScreen />,
}

/** Screens of the Turnos tab beyond the list (DI-62): the lead teacher only. */
const SLOT_SCREENS: Record<(typeof SLOT_PATHS)[number], ReactElement> = {
  '/slots/new': <NewSlotScreen />,
  '/slots/close-lesson': <CloseLessonScreen />,
  '/slots/:id/edit': <EditSlotScreen />,
  '/slots/:id/deactivate': <DeactivateSlotScreen />,
}

/** Screens of the Pagos tab beyond the list (DI-129, DI-130): the lead teacher only. */
const PAYMENT_SCREENS: Record<(typeof PAYMENT_PATHS)[number], ReactElement> = {
  '/payments/new': <RecordPaymentScreen />,
  '/payments/students/:id': <StudentPaymentsScreen />,
}

/** The student's own pieces: the same paths the teachers use, with other screens (DI-78). */
const MY_PIECE_SCREENS: Record<(typeof MY_PIECE_PATHS)[number], ReactElement> = {
  '/pieces/ideas': <IdeasScreen />,
  '/pieces/new': <NewMyPieceScreen />,
  '/pieces/:id': <MyPieceScreen />,
  '/pieces/:id/edit': <EditMyPieceScreen />,
}

/** The pieces of every student, for the lead and the assistant teacher (DI-78). */
const TEACHER_PIECE_SCREENS: Record<(typeof TEACHER_PIECE_PATHS)[number], ReactElement> = {
  '/pieces/new': <NewPieceScreen />,
  '/pieces/:id': <PieceScreen />,
  '/pieces/:id/edit': <EditPieceScreen />,
  '/pieces/:id/void': <VoidPieceScreen />,
}

/** Screens both teachers open from the account menu (DI-94). */
const TEACHER_SCREENS: Record<(typeof TEACHER_PATHS)[number], ReactElement> = {
  '/pending': <PendingScreen />,
}

/** The student asks for a make-up from their calendar (CU-07). */
const CALENDAR_SCREENS: Record<(typeof CALENDAR_PATHS)[number], ReactElement> = {
  '/calendar/makeup': <RequestMakeupScreen />,
}

/** The student asks for the withdrawal (CU-10) and reads their data (CU-21) from Inicio. */
const HOME_SCREENS: Record<(typeof HOME_PATHS)[number], ReactElement> = {
  '/home/withdrawal': <RequestWithdrawalScreen />,
  '/home/profile': <MyProfileScreen />,
}

/** The lead teacher resolves the requests listed in Pendientes (RF-16, RF-57). */
const MAKEUP_REQUEST_SCREENS: Record<(typeof MAKEUP_REQUEST_PATHS)[number], ReactElement> = {
  '/pending/makeup-requests/:id': <MakeupRequestScreen />,
  '/pending/makeup-requests/:id/reject': <RejectMakeupRequestScreen />,
  '/pending/makeup-requests/:id/counter-propose': <CounterProposeScreen />,
}

/** The lead teacher resolves the withdrawal requests listed in Pendientes (RF-21). */
const WITHDRAWAL_REQUEST_SCREENS: Record<(typeof WITHDRAWAL_REQUEST_PATHS)[number], ReactElement> = {
  '/pending/withdrawal-requests/:id': <WithdrawalRequestScreen />,
}

/** The Piezas tab is one path with a screen per role. */
function PiecesTab() {
  const { user } = useSession()
  return user?.role === 'STUDENT' ? <MyPiecesScreen /> : <PiecesScreen />
}

/** The Pagos tab is one path with a screen per role. */
function PaymentsTab() {
  const { user } = useSession()
  return user?.role === 'STUDENT' ? <MyPaymentsScreen /> : <PaymentsScreen />
}

/** Tabs that already have their screen; the others show the placeholder. */
const TAB_SCREENS: Record<string, ReactElement> = {
  '/calendar': <CalendarScreen />,
  '/home': <HomeScreen />,
  '/payments': <PaymentsTab />,
  '/pieces': <PiecesTab />,
  '/slots': <SlotsScreen />,
  '/students': <StudentsScreen />,
  '/today': <TodayScreen />,
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route
          path="/login"
          element={
            <RedirectIfAuthenticated>
              <LoginScreen />
            </RedirectIfAuthenticated>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <RedirectIfAuthenticated>
              <ForgotPasswordScreen />
            </RedirectIfAuthenticated>
          }
        />
        <Route path="/set-password" element={<SetPasswordScreen />} />
        <Route path="/health" element={<HealthScreen />} />
      </Route>
      <Route
        path="*"
        element={
          <RequireSession>
            <RoleRoutes />
          </RequireSession>
        }
      />
    </Routes>
  )
}

/** Routes for the current role; any other path goes to the role's home tab. */
function RoleRoutes() {
  const { user } = useSession()
  if (!user) return null
  const home = homePath(user.role)

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to={home} replace />} />
        {TABS_BY_ROLE[user.role].map((tab) => (
          <Route
            key={tab.path}
            path={tab.path}
            element={TAB_SCREENS[tab.path] ?? <ComingSoonScreen title={tab.label} />}
          />
        ))}
        {user.role === 'LEAD_TEACHER' &&
          ADMIN_PATHS.map((path) => (
            <Route key={path} path={path} element={ADMIN_SCREENS[path]} />
          ))}
        {user.role === 'LEAD_TEACHER' &&
          STUDENT_PATHS.map((path) => {
            const element = STUDENT_SCREENS[path]
            return element ? <Route key={path} path={path} element={element} /> : null
          })}
        {user.role === 'LEAD_TEACHER' &&
          SLOT_PATHS.map((path) => <Route key={path} path={path} element={SLOT_SCREENS[path]} />)}
        {user.role === 'LEAD_TEACHER' &&
          PAYMENT_PATHS.map((path) => (
            <Route key={path} path={path} element={PAYMENT_SCREENS[path]} />
          ))}
        {user.role === 'LEAD_TEACHER' &&
          MAKEUP_REQUEST_PATHS.map((path) => (
            <Route key={path} path={path} element={MAKEUP_REQUEST_SCREENS[path]} />
          ))}
        {user.role === 'LEAD_TEACHER' &&
          WITHDRAWAL_REQUEST_PATHS.map((path) => (
            <Route key={path} path={path} element={WITHDRAWAL_REQUEST_SCREENS[path]} />
          ))}
        {user.role === 'STUDENT' &&
          HOME_PATHS.map((path) => <Route key={path} path={path} element={HOME_SCREENS[path]} />)}
        {user.role === 'STUDENT' &&
          CALENDAR_PATHS.map((path) => (
            <Route key={path} path={path} element={CALENDAR_SCREENS[path]} />
          ))}
        {user.role !== 'STUDENT' &&
          TEACHER_PATHS.map((path) => (
            <Route key={path} path={path} element={TEACHER_SCREENS[path]} />
          ))}
        {user.role === 'STUDENT'
          ? MY_PIECE_PATHS.map((path) => (
              <Route key={path} path={path} element={MY_PIECE_SCREENS[path]} />
            ))
          : TEACHER_PIECE_PATHS.map((path) => (
              <Route key={path} path={path} element={TEACHER_PIECE_SCREENS[path]} />
            ))}
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
    </Routes>
  )
}
