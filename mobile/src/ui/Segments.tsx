import SegmentedControl from '@expo/ui/community/segmented-control'
import { tap, useC } from './parts'

/** The system's own switch between a few views of the same thing. */
export function Segments<K extends string>({ options, value, onChange }: { options: [K, string][]; value: K; onChange: (k: K) => void }) {
  const c = useC()
  return <SegmentedControl appearance={c.dark ? 'dark' : 'light'} values={options.map((o) => o[1])} selectedIndex={options.findIndex((o) => o[0] === value)}
    onChange={(e) => { const next = options[e.nativeEvent.selectedSegmentIndex]?.[0]; if (next && next !== value) { tap(); onChange(next) } }} />
}
