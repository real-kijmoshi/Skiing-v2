import { createContext, useContext, type ReactNode } from 'react'
import { ActivityIndicator, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native'
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import * as Haptics from 'expo-haptics'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { display, numerals, useColors, type Colors } from './theme'

type SymbolName = SymbolViewProps['name']

/** Set inside mountain scenes, which have their own colours. */
export const ColorsContext = createContext<Colors | null>(null)
export const useC = (): Colors => { const system = useColors(); return useContext(ColorsContext) ?? system }

const sizes = {
  title: { fontSize: 38, lineHeight: 45, fontFamily: display }, heading: { fontSize: 20, lineHeight: 25, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22 }, strong: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  small: { fontSize: 15, lineHeight: 20 }, note: { fontSize: 13, lineHeight: 18 },
  display: { fontSize: 62, lineHeight: 58, fontFamily: display, textTransform: 'uppercase', letterSpacing: -0.5 },
  poster: { fontSize: 27, lineHeight: 26, fontFamily: display, textTransform: 'uppercase' },
  huge: { fontSize: 84, lineHeight: 80, fontFamily: display, letterSpacing: -1.5 },
  number: { fontSize: 34, lineHeight: 36, fontFamily: numerals },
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

/** A floating control over the map: Liquid Glass where the system has it. */
export function Floating({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useC()
  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) return <GlassView isInteractive style={[styles.floating, style]}>{children}</GlassView>
  return <View style={[styles.floating, styles.shadow, { backgroundColor: c.card }, style]}>{children}</View>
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
      {value && <T style={{ fontFamily: numerals, fontSize: 21, lineHeight: 24 }}>{value}</T>}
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

export function Segments<K extends string>({ options, value, onChange }: { options: [K, string][]; value: K; onChange: (k: K) => void }) {
  const c = useC()
  return (
    <View accessibilityRole="tablist" style={[styles.segments, { backgroundColor: c.fill }]}>
      {options.map(([k, label]) => {
        const on = k === value
        return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} hitSlop={{ top: 6, bottom: 6 }} onPress={() => { if (!on) { tap(); onChange(k) } }}
            style={[styles.segment, on && [styles.segmentOn, { backgroundColor: c.dark ? 'rgba(255,255,255,0.2)' : c.card }]]}>
            <T kind="small" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontWeight: on ? '600' : '400' }}>{label}</T>
          </Pressable>
        )
      })}
    </View>
  )
}

export function Stats({ items }: { items: [label: string, value: string, unit?: string][] }) {
  return (
    <View style={styles.stats}>
      {items.map(([label, value, unit]) => (
        <View key={label} accessible style={styles.stat}>
          <T kind="note" dim>{label}</T>
          <T kind="number">{value}{unit && <T kind="small" dim>{` ${unit}`}</T>}</T>
        </View>
      ))}
    </View>
  )
}

export function Avatar({ text, me, selected, talking, size = 40 }: { text: string; me?: boolean; selected?: boolean; talking?: boolean; size?: number }) {
  const c = useC()
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: me ? '#ff6246' : '#0c1c3a', borderColor: selected || talking ? '#ffd84d' : '#ffffff', borderWidth: selected || talking ? 3 : 2 }]}>
      <Text allowFontScaling={false} style={{ fontFamily: numerals, fontSize: size * 0.42, color: '#ffffff' }}>{text}</Text>
    </View>
  )
}

/** The skier in a replay. */
export const Cursor = () => <View style={styles.cursor} />

export function Message({ children, retry }: { children: string; retry?: () => void }) {
  return <View style={styles.message}><T dim style={styles.center}>{children}</T>{retry && <Button kind="tinted" title="Try again" onPress={retry} />}</View>
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  button: { minHeight: 54, borderRadius: 27, borderCurve: 'continuous', paddingHorizontal: 18, paddingVertical: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  floating: { borderRadius: 24, overflow: 'visible' },
  shadow: { boxShadow: '0 4px 16px rgba(6,20,60,0.25)' },
  floatingButton: { minWidth: 48, minHeight: 48, paddingHorizontal: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  group: { gap: 8 }, groupTitle: { paddingHorizontal: 16 },
  card: { borderRadius: 24, borderCurve: 'continuous', overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  row: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowMain: { flex: 1, gap: 1 }, rowValue: { alignItems: 'flex-end', gap: 1, flexShrink: 0, maxWidth: '55%' },
  field: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 }, input: { paddingVertical: 4, minHeight: 32 },
  segments: { flexDirection: 'row', borderRadius: 12, borderCurve: 'continuous', padding: 2 },
  segment: { flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderCurve: 'continuous', paddingHorizontal: 4 },
  segmentOn: { boxShadow: '0 1px 3px rgba(0,0,0,0.16)' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, paddingHorizontal: 4 }, stat: { width: '33.33%', paddingRight: 8 },
  cursor: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#ffd84d', borderWidth: 4, borderColor: '#0c1c3a' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  message: { padding: 32, gap: 16, alignItems: 'center' },
})
