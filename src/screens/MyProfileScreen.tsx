import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { useMyProfileQuery } from '../api/me'
import { MyWithdrawal } from '../components/MyWithdrawal'
import { Notice } from '../components/Notice'
import { PhoneLink } from '../components/PhoneLink'
import { QueryError } from '../components/QueryError'
import { useBackTarget } from '../layout/backTarget'
import { enrollmentLabel, formatSlot } from '../lib/format'
import { noticeFromState } from '../lib/navState'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './MyProfileScreen.module.css'
import screenStyles from './Screen.module.css'

/** CU-21, DI-223, DI-246: the student's own data, read only (RF-55, D-33), and their withdrawal (CU-10). */
export function MyProfileScreen() {
  const headingRef = useHeadingFocus()
  useBackTarget({ to: '/home', label: 'Inicio' })
  const location = useLocation()
  const [notice, setNotice] = useState(() => noticeFromState(location.state))
  const profile = useMyProfileQuery()
  const data = profile.data

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Mi perfil
      </h1>

      {notice && <Notice {...notice} onClose={() => setNotice(null)} />}

      {profile.isPending && (
        <>
          <p role="status">Cargando tu perfil…</p>
          <div className={styles.skeleton} aria-hidden="true" />
        </>
      )}

      {profile.isError && !data && (
        <QueryError
          title="No pudimos cargar tu perfil"
          reason={readErrorText(profile.error)}
          onRetry={() => void profile.refetch()}
          retrying={profile.isFetching}
        />
      )}

      {data && (
        <dl className={styles.data}>
          <div className={styles.row}>
            <dt>Nombre</dt>
            <dd>{data.name}</dd>
          </div>
          <div className={styles.row}>
            <dt>Email</dt>
            <dd>{data.email}</dd>
          </div>
          <div className={styles.row}>
            <dt>Teléfono</dt>
            <dd>
              <PhoneLink name={data.name} phone={data.phone} />
            </dd>
          </div>
          <div className={styles.row}>
            <dt>Modalidad</dt>
            <dd>{enrollmentLabel(data.enrollmentType)}</dd>
          </div>
          <div className={styles.row}>
            <dt>Turno fijo</dt>
            <dd>{data.fixedSlot ? formatSlot(data.fixedSlot) : 'Sin turno fijo.'}</dd>
          </div>
        </dl>
      )}

      {data && <p className={screenStyles.hint}>Si tenés que cambiar algún dato, avisale al taller.</p>}

      <div className={styles.withdrawal}>
        <MyWithdrawal />
      </div>

      <Link className={screenStyles.secondaryButton} to="/home">
        Volver a Inicio
      </Link>
    </section>
  )
}
