import React from 'react';
import { Text, View } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { brl, useTheme } from './ui';
import type { Palette } from '../theme';

function categoryArcs(data: { category: string; total: number }[], sum: number, r: number, inner: number, colors: Palette) {
  let angle = -Math.PI / 2;
  return data.map((d, i) => {
    const sweep = (d.total / sum) * Math.PI * 2;
    const a0 = angle;
    const a1 = angle + Math.min(sweep, Math.PI * 2 - 0.0001);
    angle += sweep;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad: number, rr: number) => `${r + rr * Math.cos(rad)} ${r + rr * Math.sin(rad)}`;
    const path = `M ${p(a0, r)} A ${r} ${r} 0 ${large} 1 ${p(a1, r)} L ${p(a1, inner)} A ${inner} ${inner} 0 ${large} 0 ${p(a0, inner)} Z`;
    return <Path key={d.category} d={path} fill={colors.chart[i % colors.chart.length]} stroke={colors.card} strokeWidth={2} />;
  });
}

/** Donut of the share per category, with a legend. */
export function CategoryDonut({ data, size = 180 }: { data: { category: string; total: number }[]; size?: number }) {
  const { colors, styles } = useTheme();
  const sum = data.reduce((s, d) => s + d.total, 0);
  if (!sum) return null;
  const r = size / 2;
  const inner = r * 0.6;
  const arcs = categoryArcs(data, sum, r, inner, colors);
  return (
    <View>
      <View style={{ alignItems: 'center', marginBottom: 12 }}>
        <View style={{ width: size, height: size }}>
          <Svg width={size} height={size}>
            <G>{arcs}</G>
          </Svg>
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.muted, fontSize: 11 }}>{data.length} categories</Text>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{brl(sum)}</Text>
          </View>
        </View>
      </View>
      {data.map((d, i) => (
        <View key={d.category} style={[styles.row, { paddingVertical: 4 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.chart[i % colors.chart.length], marginRight: 8 }} />
            <Text style={{ color: colors.text, flex: 1 }} numberOfLines={1}>
              {d.category}
            </Text>
          </View>
          <Text style={{ color: colors.muted, marginRight: 10 }}>{Math.round((d.total / sum) * 100)}%</Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{brl(d.total)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Vertical bars of spend per month (YYYY-MM). */
export function MonthBars({ data, width, height = 160 }: { data: { month: string; total: number }[]; width: number; height?: number }) {
  const { colors } = useTheme();
  if (!data.length) return null;
  const max = Math.max(...data.map((d) => d.total)) || 1;
  const labelH = 18;
  const gap = 6;
  const barW = Math.max(6, Math.min(40, (width - gap * (data.length + 1)) / data.length));
  const totalW = data.length * (barW + gap) + gap;
  return (
    <Svg width={Math.max(width, totalW)} height={height + labelH}>
      {data.map((d, i) => {
        const h = Math.max(2, (d.total / max) * (height - 16));
        const x = gap + i * (barW + gap);
        const [y, m] = d.month.split('-');
        return (
          <G key={d.month}>
            <Rect x={x} y={height - h} width={barW} height={h} rx={5} fill={i === data.length - 1 ? colors.primary : colors.chart[1]} opacity={i === data.length - 1 ? 1 : 0.55} />
            <SvgText x={x + barW / 2} y={height + 13} fontSize={10} fill={colors.muted} textAnchor="middle">
              {data.length > 12 ? m : `${m}/${y.slice(2)}`}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}
