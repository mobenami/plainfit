import styles from './HomeScreen.module.css'

export function HomeScreen() {
  return (
    <main className={styles.screen}>
      <h1 className={styles.title}>PlainFit</h1>
      <p className={styles.tagline}>Bodyweight workouts at home.</p>
    </main>
  )
}
