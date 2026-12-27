import type { ReactNode } from 'react'
import { ActivityIndicator, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native'
import { BlurView } from 'expo-blur'
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import * as Haptics from 'expo-haptics'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { useColors, type Colors } from './theme'

type SymbolName = SymbolViewProps['name']

export const useC: () => Colors = useColors

const figures: TextStyle = { fontVariant: ['tabular-nums'] }
const sizes = {
  display: { fontSize: 40, lineHeight: 46, fontWeight: '700', letterSpacing: -1.2 }, title: { fontSize: 27, lineHeight: 33, fontWeight: '700', letterSpacing: -0.6 }, heading: { fontSize: 20, lineHeight: 25, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22 }, strong: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  small: { fontSize: 15, lineHeight: 20 }, note: { fontSize: 13, lineHeight: 18 },
  number: { fontSize: 32, lineHeight: 37, fontWeight: '700', letterSpacing: -1.1, ...figures },
  huge: { fontSize: 64, lineHeight: 70, fontWeight: '700', letterSpacing: -3, ...figures },
} satisfies Record<string, TextStyle>

export function T({ kind = 'body', dim, color, style, children, ...rest }: {
  kind?: keyof typeof sizes; dim?: boolean; color?: string; style?: StyleProp<TextStyle>; children: ReactNode
} & Omit<React.ComponentProps<typeof Text>, 'style'>) {
  const c = useC()
  return <Text {...rest} style={[sizes[kind], { color: color ?? (dim ? c.dim : c.text) }, style]}>{children}</Text>
}

export function Icon({ name, size = 20, color }: { name: SymbolName; size?: number; color?: string }) {
  const c = useC()
  return <SymbolView name={name} size={size} tintColor={color ?? c.text} />
}

export const tap = () => { void Haptics.selectionAsync() }

export function Button({ title, icon, kind = 'filled', busy, disabled, style, onPress, ...rest }: {
  title: string; icon?: SymbolName; kind?: 'filled' | 'tinted' | 'plain' | 'danger'; busy?: boolean; style?: StyleProp<ViewStyle>; onPress: () => void
} & Omit<PressableProps, 'style' | 'onPress' | 'children'>) {
  const c = useC()
  const ink = { filled: c.onAccent, tinted: c.text, plain: c.accentText, danger: c.red }[kind]
  const background = { filled: c.accent, tinted: c.fill, plain: 'transparent', danger: 'transparent' }[kind]
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }} disabled={disabled || busy}
      onPress={() => { tap(); onPress() }} {...rest}
      style={({ pressed }) => [styles.button, { backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}>
      {busy ? <ActivityIndicator color={ink} /> : <>
        {icon && <Icon name={icon} size={18} color={ink} />}
        <T kind="strong" color={ink} style={styles.center}>{title}</T>
      </>}
    </Pressable>
  )
}

/** The material behind panels: Liquid Glass on iOS 26, blur on older iPhones, a solid tone on Android. Fills its parent. */
export function Glass() {
  const c = useC()
  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) return <GlassView colorScheme="dark" tintColor={c.glass} style={StyleSheet.absoluteFill} />
  if (Platform.OS === 'ios') return <BlurView tint="dark" intensity={60} style={[StyleSheet.absoluteFill, { backgroundColor: c.glass }]} />
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: c.solid }]} />
}

/** A rounded glass panel over the map. */
export function Floating({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useC()
  return <View style={[styles.floating, { borderColor: c.line }, style]}><Glass />{children}</View>
}

export function FloatingButton({ icon, label, title, onPress }: { icon: SymbolName; label: string; title?: string; onPress: () => void }) {
  return (
    <Floating>
      <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={() => { tap(); onPress() }} style={styles.floatingButton}>
        <Icon name={icon} size={20} />
        {title && <T kind="strong" maxFontSizeMultiplier={1.3}>{title}</T>}
      </Pressable>
    </Floating>
  )
}

/** An inset group of rows, as in iOS Settings. */
export function Group({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  const c = useC()
  const rows = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean)
  return (
    <View style={styles.group}>
      {title && <T kind="heading" accessibilityRole="header" style={styles.groupTitle}>{title}</T>}
      <View style={[styles.card, { backgroundColor: c.card }]}>
        {rows.map((row, i) => (
          <View key={(row as { key?: string }).key ?? i}>
            {i > 0 && <View style={[styles.separator, { backgroundColor: c.line }]} />}
            {row}
          </View>
        ))}
      </View>
      {note && <T kind="note" dim style={styles.groupTitle}>{note}</T>}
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
      <Switch accessibilityLabel={title} accessibilityHint={detail} value={value} onValueChange={onChange} trackColor={{ true: '#34c759' }} />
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

export function Segments<K extends string>({ options, value, onChange }: { options: [K, string][]; value: K; onChange: (k: K) => void }) {
  const c = useC()
  return (
    <View accessibilityRole="tablist" style={[styles.segments, { backgroundColor: c.fill }]}>
      {options.map(([k, label]) => {
        const on = k === value
        return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} hitSlop={{ top: 7, bottom: 7 }} onPress={() => { if (!on) { tap(); onChange(k) } }}
            style={[styles.segment, on && [styles.segmentOn, { backgroundColor: 'rgba(255,255,255,0.24)' }]]}>
            <T kind="small" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontWeight: on ? '600' : '400' }}>{label}</T>
          </Pressable>
        )
      })}
    </View>
  )
}

export function Stats({ items, plain }: { items: [label: string, value: string, unit?: string][]; plain?: boolean }) {
  const c = useC()
  return (
    <View style={[styles.stats, !plain && [styles.card, styles.padded, { backgroundColor: c.card }]]}>
      {items.map(([label, value, unit]) => (
        <View key={label} accessible style={styles.stat}>
          <T kind="note" dim>{label}</T>
          <T kind="number" style={styles.stat3} numberOfLines={1} adjustsFontSizeToFit>{value}{unit && <T kind="note" dim style={styles.unit}>{` ${unit}`}</T>}</T>
        </View>
      ))}
    </View>
  )
}

export function Avatar({ text, me, selected, talking, size = 40 }: { text: string; me?: boolean; selected?: boolean; talking?: boolean; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: me ? '#0a7aff' : '#3b4b6b', borderColor: talking ? '#34c759' : '#ffffff', borderWidth: talking ? 4 : selected ? 3 : 2 }]}>
      <Text allowFontScaling={false} style={{ fontWeight: '600', fontSize: size * 0.36, color: '#ffffff' }}>{text}</Text>
    </View>
  )
}

/** The skier in a replay. */
export const Cursor = () => <View style={styles.cursor} />

export function Message({ children, retry }: { children: string; retry?: () => void }) {
  return <View style={styles.message}><T dim style={styles.center}>{children}</T>{retry && <Button kind="tinted" title="Try again" onPress={retry} />}</View>
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' }, unit: { letterSpacing: 0 }, stat3: { fontSize: 25, lineHeight: 31, letterSpacing: -0.7 },
  button: { minHeight: 54, borderRadius: 27, borderCurve: 'continuous', paddingHorizontal: 18, paddingVertical: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  floating: { borderRadius: 28, borderCurve: 'continuous', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  floatingButton: { minWidth: 48, minHeight: 48, paddingHorizontal: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  group: { gap: 8 }, groupTitle: { paddingHorizontal: 16 },
  card: { borderRadius: 24, borderCurve: 'continuous', overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  row: { minHeight: 54, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowMain: { flex: 1, gap: 1 }, rowValue: { alignItems: 'flex-end', gap: 1, flexShrink: 0, maxWidth: '55%' },
  field: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 }, input: { paddingVertical: 4, minHeight: 32 },
  segments: { flexDirection: 'row', borderRadius: 19, borderCurve: 'continuous', padding: 3 },
  segment: { flex: 1, minHeight: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderCurve: 'continuous', paddingHorizontal: 4 },
  segmentOn: { boxShadow: '0 1px 3px rgba(0,0,0,0.16)' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 }, padded: { padding: 18 }, stat: { width: '33.33%', paddingRight: 8 },
  cursor: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#ffffff', borderWidth: 7, borderColor: '#0a7aff', boxShadow: '0 1px 4px rgba(0,0,0,0.4)' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  message: { padding: 32, gap: 16, alignItems: 'center' },
})
