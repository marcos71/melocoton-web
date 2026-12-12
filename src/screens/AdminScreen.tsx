import { Link } from 'react-router'
import styles from './Screen.module.css'

/** Settings (lead teacher): the workshop parameters and the assistant teachers. */
export function AdminScreen() {
  return (
    <section className={styles.screen}>
      <h1 className={styles.title}>Ajustes</h1>
      <ul className={styles.menuList}>
        <li>
          <Link className={styles.menuLink} to="/admin/settings">
            <span className={styles.menuLinkTitle}>Parámetros</span>
            <span className={styles.menuLinkHint}>Plazos, vencimientos y día de pago.</span>
          </Link>
        </li>
        <li>
          <Link className={styles.menuLink} to="/admin/assistant-teachers">
            <span className={styles.menuLinkTitle}>Docentes secundarios</span>
            <span className={styles.menuLinkHint}>Crear, consultar y desactivar cuentas.</span>
          </Link>
        </li>
      </ul>
    </section>
  )
}
