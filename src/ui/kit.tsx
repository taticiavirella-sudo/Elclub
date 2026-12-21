// Piezas visuales reutilizables. Todas las pantallas se arman con estas.
import type { ReactNode } from "react";
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, fonts, MAX_WIDTH, radius, space } from "./theme";

export function Screen({ children, scroll = true, wide }: { children: ReactNode; scroll?: boolean; wide?: boolean }) {
  const inner = <View style={[s.inner, wide && { maxWidth: 1100 }]}>{children}</View>;
  return (
    <SafeAreaView style={s.screen} edges={["bottom", "left", "right"]}>
      {scroll ? <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">{inner}</ScrollView> : inner}
    </SafeAreaView>
  );
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.title, style]} accessibilityRole="header">{children}</Text>;
}

export function Subtitle({ children }: { children: ReactNode }) {
  return <Text style={s.subtitle}>{children}</Text>;
}

export function T({ children, muted, bold, style, ...rest }: {
  children: ReactNode; muted?: boolean; bold?: boolean; style?: StyleProp<TextStyle>; numberOfLines?: number; onPress?: () => void;
}) {
  return <Text style={[s.text, muted && s.muted, bold && s.bold, style]} {...rest}>{children}</Text>;
}

export function Button({ label, onPress, variant = "solid", disabled, loading, small, style }: {
  label: string; onPress: () => void; variant?: "solid" | "ghost" | "danger"; disabled?: boolean; loading?: boolean;
  small?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        s.btn, small && s.btnSmall, variant !== "solid" && s.btnGhost, variant === "danger" && s.btnDanger,
        off && s.btnOff, pressed && !off && s.pressed, style,
      ]}
    >
      {loading ? <ActivityIndicator color={variant === "solid" ? "#000" : colors.accent} /> : (
        <Text style={[s.btnText, small && s.btnTextSmall, variant !== "solid" && s.btnTextGhost, variant === "danger" && { color: colors.danger }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.faint} style={s.input} accessibilityLabel={label} {...props} />
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress)
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.card, pressed && s.pressed, style]}>
        {children}
      </Pressable>
    );
  return <View style={[s.card, style]}>{children}</View>;
}

export function Row({ children, style, gap = space.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>;
}

export function Chip({ label, selected, onPress, disabled }: { label: string; selected?: boolean; onPress?: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      onPress={disabled ? undefined : onPress}
      style={[s.chip, selected && s.chipOn, disabled && s.btnOff]}
    >
      <Text style={[s.chipText, selected && { color: "#000" }]}>{label}</Text>
    </Pressable>
  );
}

export function Segmented<V extends string | number>({ options, value, onChange }: {
  options: { value: V; label: string }[]; value: V; onChange: (v: V) => void;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {options.map((o) => <Chip key={String(o.value)} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />)}
    </View>
  );
}

export function Stepper({ value, onChange, label, min = 0 }: { value: number; onChange: (v: number) => void; label?: string; min?: number }) {
  return (
    <Row gap={4}>
      {label ? <Text style={s.stepLabel}>{label}</Text> : null}
      <Pressable accessibilityLabel={`Restar ${label ?? ""}`} onPress={() => value > min && onChange(value - 1)} style={s.stepBtn}>
        <Text style={s.stepBtnText}>−</Text>
      </Pressable>
      <Text style={s.stepValue}>{value}</Text>
      <Pressable accessibilityLabel={`Sumar ${label ?? ""}`} onPress={() => onChange(value + 1)} style={s.stepBtn}>
        <Text style={s.stepBtnText}>+</Text>
      </Pressable>
    </Row>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return <View style={s.err} accessibilityRole="alert"><Text style={s.errText}>{message}</Text></View>;
}

export function Loading() {
  return <View style={s.center}><ActivityIndicator color={colors.accent} size="large" /></View>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={s.empty}>
      <Text style={s.emptyTitle}>{title}</Text>
      {children ? <Text style={[s.text, s.muted, { textAlign: "center" }]}>{children}</Text> : null}
    </View>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ marginTop: space.lg }}>
      <Row style={{ justifyContent: "space-between", marginBottom: space.sm }}>
        <Text style={s.section}>{title}</Text>
        {right}
      </Row>
      {children}
    </View>
  );
}

export function Kpi({ value, label }: { value: string | number; label: string }) {
  return (
    <View style={s.kpi}>
      <Text style={s.kpiValue}>{value}</Text>
      <Text style={s.kpiLabel}>{label}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  inner: { width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center", padding: space.lg, flexGrow: 1 },
  title: { fontFamily: fonts.display, fontSize: 34, color: colors.accent, textTransform: "uppercase", letterSpacing: 1, marginBottom: space.sm },
  subtitle: { fontFamily: fonts.body, fontSize: 15, color: colors.muted, marginBottom: space.lg, lineHeight: 21 },
  section: { fontFamily: fonts.display, fontSize: 22, color: colors.accent, textTransform: "uppercase", letterSpacing: 0.8 },
  text: { fontFamily: fonts.body, fontSize: 16, color: colors.text, lineHeight: 22 },
  muted: { color: colors.muted },
  bold: { fontFamily: fonts.bodyBold },
  label: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.muted, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 },
  input: {
    backgroundColor: "#0b0b02", borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radius.md,
    color: colors.text, fontFamily: fonts.body, fontSize: 16, paddingHorizontal: space.md, paddingVertical: 12,
  },
  btn: { backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 13, paddingHorizontal: space.lg, alignItems: "center", justifyContent: "center", minHeight: 48 },
  btnSmall: { paddingVertical: 7, paddingHorizontal: space.md, minHeight: 36, borderRadius: radius.sm },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.accent },
  btnDanger: { borderColor: colors.danger },
  btnOff: { opacity: 0.4 },
  btnText: { fontFamily: fonts.display, fontSize: 19, color: "#000", textTransform: "uppercase", letterSpacing: 1 },
  btnTextSmall: { fontSize: 15 },
  btnTextGhost: { color: colors.accent },
  pressed: { opacity: 0.75 },
  card: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderLeftWidth: 4, borderLeftColor: colors.accent,
    borderRadius: radius.lg, padding: space.md, marginBottom: space.md,
  },
  chip: { borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: "#0b0b02", borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: 14 },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontFamily: fonts.displayMedium, fontSize: 16, color: colors.text, letterSpacing: 0.5 },
  stepLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, marginRight: 2 },
  stepBtn: { width: 34, height: 34, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: "#0b0b02", alignItems: "center", justifyContent: "center" },
  stepBtnText: { color: colors.accent, fontSize: 18, fontFamily: fonts.bodyBold },
  stepValue: { minWidth: 24, textAlign: "center", color: colors.text, fontFamily: fonts.bodyBold, fontSize: 16, fontVariant: ["tabular-nums"] },
  err: { backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.danger, borderRadius: radius.md, padding: space.md, marginVertical: space.sm },
  errText: { color: "#ffb59c", fontFamily: fonts.body, fontSize: 14 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl, backgroundColor: colors.bg },
  empty: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.lineStrong, borderRadius: radius.lg, padding: space.xl, alignItems: "center", gap: space.xs },
  emptyTitle: { fontFamily: fonts.display, fontSize: 24, color: colors.accent, textTransform: "uppercase" },
  kpi: { flex: 1, minWidth: 80, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderBottomWidth: 3, borderBottomColor: colors.accent, borderRadius: radius.md, paddingVertical: space.sm, alignItems: "center" },
  kpiValue: { fontFamily: fonts.display, fontSize: 28, color: colors.accent },
  kpiLabel: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.muted, textTransform: "uppercase", letterSpacing: 1 },
});
