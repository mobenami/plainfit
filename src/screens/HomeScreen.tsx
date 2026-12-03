import { useLoaderData } from 'react-router'
import type { HomeData } from '../app/loaders'
import { Screen } from '../components/Screen'
import styles from './HomeScreen.module.css'

export function HomeScreen() {
  const { programName, nextWorkout } = useLoaderData<HomeData>()
  return (
    <Screen>
      <h1 className={styles.title}>PlainFit</h1>
      <section className={styles.card}>
        <p className={styles.program}>{programName}</p>
        <p>Next workout: {nextWorkout}</p>
      </section>
    </Screen>
  )
}
