import React from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, TextInputProps, View, ViewProps } from 'react-native';
import { useTheme } from '../theme';
import { Icon, IconName } from './Icon';

export { useTheme } from '../theme';
export { Icon } from './Icon';
export type { IconName } from './Icon';

export const brl = (n: number) =>
  'R$ ' + (Math.round(n * 100) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
}) {
  const { colors, styles } = useTheme();
  const bg =
    kind === 'primary' ? colors.primary : kind === 'danger' ? colors.dangerSoft : kind === 'secondary' ? colors.primarySoft : 'transparent';
  const fg = kind === 'primary' ? colors.primaryText : kind === 'danger' ? colors.danger : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? (
            <View style={{ marginRight: 8 }}>
              <Icon name={icon} size={18} color={fg} />
            </View>
          ) : null}
          <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ style, ...props }: ViewProps) {
  const { styles } = useTheme();
  return <View style={[styles.card, style]} {...props} />;
}

export function Input({ label, style, ...props }: TextInputProps & { label?: string }) {
  const { colors, styles } = useTheme();
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput placeholderTextColor={colors.muted} style={[styles.input, style]} {...props} />
    </View>
  );
}

export function Empty({ text, icon = 'receipt' }: { text: string; icon?: IconName }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', marginTop: 48, paddingHorizontal: 32 }}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 14,
        }}
      >
        <Icon name={icon} size={32} color={colors.primary} />
      </View>
      <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 14, lineHeight: 20 }}>{text}</Text>
    </View>
  );
}

/** Rounded square with an icon, used at the start of list rows. */
export function IconBubble({ name, color, bg }: { name: IconName; color?: string; bg?: string }) {
  const { colors, styles } = useTheme();
  return (
    <View style={[styles.iconBubble, bg ? { backgroundColor: bg } : null]}>
      <Icon name={name} size={20} color={color ?? colors.primary} />
    </View>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress: () => void; icon?: IconName }) {
  const { colors, styles } = useTheme();
  const fg = on ? colors.primaryText : colors.text;
  return (
    <Pressable onPress={onPress} style={[styles.chip, on && styles.chipOn, { flexDirection: 'row', alignItems: 'center' }]}>
      {icon ? (
        <View style={{ marginRight: 6 }}>
          <Icon name={icon} size={15} color={fg} />
        </View>
      ) : null}
      <Text style={{ color: fg, fontWeight: on ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}
