import { useState, type ReactNode } from 'react'
import { Button, T, useC } from './parts'
import { Screen } from './Screen'

/** The body of a sheet with a few fields and one action. */
export function FormSheet({ children, action, disabled, danger, onSubmit }: { children: ReactNode; action: string; disabled?: boolean; danger?: boolean; onSubmit: () => Promise<void> }) {
  return <Screen sheet><Inner action={action} disabled={disabled} danger={danger} onSubmit={onSubmit}>{children}</Inner></Screen>
}
function Inner({ children, action, disabled, danger, onSubmit }: Parameters<typeof FormSheet>[0]) {
  const c = useC()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    setBusy(true)
    setError('')
    try { await onSubmit() } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  return <>
    {children}
    {!!error && <T color={c.red} accessibilityRole="alert">{error}</T>}
    <Button title={action} kind={danger ? 'danger' : 'filled'} busy={busy} disabled={disabled} onPress={submit} />
  </>
}
