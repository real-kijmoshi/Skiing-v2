import type { ReactNode } from 'react'
import { ActivityIndicator, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { feel } from '../lib/haptics'
import { FONT, GLASS, Lit, useColors, type Colors } from './theme'
import { Glass } from './Glass'
import { Sign } from './Sign'

type SymbolName = SymbolViewProps['name']

export const useC: () => Colors = useColors

const figures: TextStyle = { fontVariant: ['tabular-nums'] }
const text = { fontWeight: '400' } as const, bold = { fontWeight: '600' } as const, sign = { fontFamily: FONT.sign, letterSpacing: -0.3 }
const sizes = {
  display: { fontSize: 68, lineHeight: 68, ...sign }, title: { fontSize: 40, lineHeight: 42, ...sign }, heading: { fontSize: 28, lineHeight: 32, ...sign },
  body: { fontSize: 17, lineHeight: 22, ...text }, strong: { fontSize: 17, lineHeight: 22, ...bold },
  small: { fontSize: 15, lineHeight: 20, ...text }, note: { fontSize: 13, lineHeight: 18, ...text },
  number: { fontSize: 46, lineHeight: 48, ...sign }, huge: { fontSize: 130, lineHeight: 132, ...sign, letterSpacing: -2 },
} satisfies Record<string, TextStyle>

export function T({ kind = 'body', dim, color, style, children, ...rest }: {
  kind?: keyof typeof sizes; dim?: boolean; color?: string; style?: StyleProp<TextStyle>; children: ReactNode
} & Omit<React.ComponentProps<typeof Text>, 'style'>) {
  const c = useC()
  // Large text settings grow what you read. Figures are large already.
  return <Text maxFontSizeMultiplier={'letterSpacing' in sizes[kind] ? 1.25 : 2} {...rest} style={[sizes[kind], { color: color ?? (dim ? c.dim : c.text) }, style]}>{children}</Text>
}

export function Icon({ name, size = 20, color }: { name: SymbolName; size?: number; color?: string }) {
  const c = useC()
  return <SymbolView name={name} size={size} tintColor={color ?? c.text} />
}

export const tap = feel.tick

export function Button({ title, icon, kind = 'filled', busy, disabled, style, onPress, ...rest }: {
  title: string; icon?: SymbolName; kind?: 'filled' | 'tinted' | 'plain' | 'danger'; busy?: boolean; style?: StyleProp<ViewStyle>; onPress: () => void
} & Omit<PressableProps, 'style' | 'onPress' | 'children'>) {
  const c = useC()
  const ink = { filled: c.onAccent, tinted: c.text, plain: c.accentText, danger: c.red }[kind]
  const background = { filled: c.accent, tinted: c.fill, plain: 'transparent', danger: 'transparent' }[kind]
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }} disabled={disabled || busy}
      onPress={() => { tap(); onPress() }} {...rest}
      style={({ pressed }) => [styles.button, { backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, style]}>
      {busy ? <ActivityIndicator color={ink} /> : <>
        {icon && <Icon name={icon} size={18} color={ink} />}
        <T kind="strong" color={ink} style={[styles.center, kind === 'filled' && styles.loud]}>{title}</T>
      </>}
    </Pressable>
  )
}

/** Something that has to be read on top of a map. */
export function Floating({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Lit value={GLASS}><View style={[styles.floating, style]}><Glass />{children}</View></Lit>
}
/** A round button on the mountain. */
export function FloatingButton({ icon, label, onPress }: { icon: SymbolName; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={() => { tap(); onPress() }} style={({ pressed }) => pressed && styles.pressed}><Floating style={styles.roundButton}><Icon name={icon} size={20} color="#ffffff" /></Floating></Pressable>
}

/** An inset group of rows, as in iOS Settings. */
export function Group({ title, note, inset = 0, action, children }: { title?: string; note?: string; /** Where the lines between rows begin, past a sign. */ inset?: number; action?: ReactNode; children: ReactNode }) {
  const c = useC()
  const rows = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean)
  return (
    <View style={styles.group}>
      {title && <View style={styles.groupHead}><T kind="heading" accessibilityRole="header" style={styles.groupTitle}>{title}</T>{action}</View>}
      <View style={[styles.card, { backgroundColor: c.card }]}>
        {rows.map((row, i) => (
          <View key={(row as { key?: string }).key ?? i}>
            {i > 0 && <View style={[styles.separator, inset > 0 && { marginLeft: inset }, { backgroundColor: c.line }]} />}
            {row}
          </View>
        ))}
      </View>
      {note && <T kind="note" dim style={styles.groupNote}>{note}</T>}
    </View>
  )
}

export function Row({ title, detail, value, valueDetail, left, chevron, selected, danger, onPress }: {
  title: string; detail?: string; value?: string; valueDetail?: string; left?: ReactNode; chevron?: boolean; selected?: boolean; danger?: boolean; onPress?: () => void
}) {
  const c = useC()
  const content = <>
    {left}
    <View style={styles.rowMain}>
      <T color={danger ? c.red : undefined}>{title}</T>
      {detail && <T kind="note" dim>{detail}</T>}
    </View>
    {(value || valueDetail) && <View style={styles.rowValue}>
      {value && <T dim={!valueDetail} style={figures}>{value}</T>}
      {valueDetail && <T kind="note" dim>{valueDetail}</T>}
    </View>}
    {selected && <Icon name={{ ios: 'checkmark', android: 'check' }} size={16} color={c.accentText} />}
    {chevron && <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={13} color={c.dim} />}
  </>
  if (!onPress) return <View accessible style={styles.row}>{content}</View>
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { tap(); onPress() }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.fill }]}>{content}</Pressable>
  )
}

export function Toggle({ title, detail, value, onChange }: { title: string; detail: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useC()
  return (
    <View style={styles.row}>
      <View style={styles.rowMain}><T>{title}</T><T kind="note" dim>{detail}</T></View>
      <Switch accessibilityLabel={title} accessibilityHint={detail} value={value} onValueChange={onChange} trackColor={{ true: c.accent }} />
    </View>
  )
}

export function Field({ label, style, ...props }: { label: string } & TextInputProps) {
  const c = useC()
  return (
    <View style={styles.field}>
      <T kind="note" dim>{label}</T>
      <TextInput testID={label} accessibilityLabel={label} placeholderTextColor={c.dim} selectionColor={c.accent} {...props}
        style={[sizes.body, styles.input, { color: c.text }, style]} />
    </View>
  )
}

export function Stats({ items }: { items: [label: string, value: string, unit?: string][] }) {
  return (
    <View style={styles.stats}>
      {items.map(([label, value, unit]) => (
        <View key={label} accessible style={styles.stat}>
          <T kind="number" style={styles.stat3} numberOfLines={1} adjustsFontSizeToFit>{value}{unit && <T kind="small" dim style={styles.unit}>{` ${unit}`}</T>}</T>
          <T kind="note" dim>{label}</T>
        </View>
      ))}
    </View>
  )
}

/** A person, as a sign. */
export function Avatar({ text, me, selected, talking, size = 40 }: { text: string; me?: boolean; selected?: boolean; talking?: boolean; size?: number }) {
  return <Sign label={text} size={selected ? size + 4 : size} color={me ? '#f23a0f' : '#0d1b3a'} ring={talking ? '#4ade80' : '#ffffff'} />
}

/** The skier in a replay on the map. */
export const Cursor = () => <View style={styles.cursor} />

export function Message({ children, retry }: { children: string; retry?: () => void }) {
  return <View style={styles.message}><T>{children}</T>{retry && <Button kind="tinted" title="Try again" onPress={retry} />}</View>
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' }, loud: { fontSize: 18, lineHeight: 24 }, unit: { letterSpacing: 0, fontFamily: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }) }, stat3: { fontSize: 42, lineHeight: 44 },
  button: { minHeight: 52, borderRadius: 26, paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 }, roundButton: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  floating: { borderRadius: 24, overflow: 'hidden' },
  group: { gap: 8 }, groupTitle: { flex: 1 }, groupHead: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingHorizontal: 4 }, groupNote: { paddingHorizontal: 16 }, card: { borderRadius: 22, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  row: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowMain: { flex: 1, gap: 1 }, rowValue: { alignItems: 'flex-end', gap: 1, flexShrink: 0, maxWidth: '55%' },
  field: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 }, input: { paddingVertical: 4, minHeight: 32 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 }, stat: { width: '33.33%', paddingRight: 8 },
  cursor: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#ffffff', borderWidth: 7, borderColor: '#f23a0f' },
  message: { paddingVertical: 16, gap: 16, alignItems: 'flex-start' },
})
