import type { Key, ReactNode } from 'react'
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components'
import styles from './ViewTabs.module.css'

export type ViewTabOption<T extends string> = { value: T; label: string }

type ViewTabsProps<T extends string> = {
  /** Accessible name of the tab list. */
  label: string
  options: ViewTabOption<T>[]
  value: T
  onChange: (value: T) => void
  /** The panel of the selected tab: one tab list, one visible panel. */
  children: ReactNode
}

/**
 * Two or three views of one screen as real tabs (underlined, unlike the filter pills). The
 * selection is controlled, so the screen keeps it in the URL (DI-138).
 */
export function ViewTabs<T extends string>({ label, options, value, onChange, children }: ViewTabsProps<T>) {
  function select(key: Key) {
    const option = options.find((candidate) => candidate.value === key)
    if (option) onChange(option.value)
  }

  return (
    <Tabs selectedKey={value} onSelectionChange={select} className={styles.tabs}>
      <TabList aria-label={label} className={styles.list}>
        {options.map((option) => (
          <Tab key={option.value} id={option.value} className={styles.tab}>
            {option.label}
          </Tab>
        ))}
      </TabList>
      <TabPanel id={value} className={styles.panel}>
        {children}
      </TabPanel>
    </Tabs>
  )
}
