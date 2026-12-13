import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { PROVIDERS, Provider, getProviderConfig, loadAiSettings, saveAiSettings, testConnection } from '../lib/ai';
import { Button, Card, Chip, Icon, IconName, Input, useTheme } from '../components/ui';
import type { ThemeMode } from '../theme';

const MODES: { mode: ThemeMode; label: string; icon: IconName }[] = [
  { mode: 'system', label: 'System', icon: 'phone' },
  { mode: 'light', label: 'Light', icon: 'sun' },
  { mode: 'dark', label: 'Dark', icon: 'moon' },
];

export default function SettingsScreen() {
  const { colors, styles, mode, setMode } = useTheme();
  const [provider, setProvider] = useState<Provider>('claude');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(PROVIDERS.claude.defaultModel);
  const [testing, setTesting] = useState(false);

  const pick = useCallback(async (p: Provider) => {
    setProvider(p);
    const c = await getProviderConfig(p);
    setApiKey(c.apiKey);
    setModel(c.model);
  }, []);

  useEffect(() => {
    loadAiSettings().then((s) => s && pick(s.provider));
  }, [pick]);

  const save = async () => {
    await saveAiSettings({ provider, apiKey, model });
    Alert.alert('Saved', `${PROVIDERS[provider].label} is now the active AI provider.`);
  };

  const test = async () => {
    setTesting(true);
    try {
      await saveAiSettings({ provider, apiKey, model });
      const ok = await testConnection({ provider, apiKey, model: model || PROVIDERS[provider].defaultModel });
      Alert.alert(ok ? 'Connection works' : 'Unexpected answer from the AI');
    } catch (e: any) {
      Alert.alert('Connection failed', e?.message ?? String(e));
    } finally {
      setTesting(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      <Card>
        <View style={[styles.row, { justifyContent: 'flex-start', marginBottom: 10 }]}>
          <Icon name={mode === 'dark' ? 'moon' : 'sun'} size={18} color={colors.primary} />
          <Text style={[styles.h2, { marginBottom: 0, marginLeft: 8 }]}>Appearance</Text>
        </View>
        <View style={{ flexDirection: 'row', backgroundColor: colors.cardAlt, borderRadius: 14, padding: 4 }}>
          {MODES.map((m) => {
            const on = mode === m.mode;
            return (
              <Pressable
                key={m.mode}
                onPress={() => setMode(m.mode)}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: on ? colors.primary : 'transparent',
                }}
              >
                <Icon name={m.icon} size={16} color={on ? colors.primaryText : colors.muted} />
                <Text style={{ marginLeft: 6, fontWeight: '700', color: on ? colors.primaryText : colors.muted }}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.muted, { marginTop: 8 }]}>System follows your phone&apos;s dark mode setting.</Text>
      </Card>

      <Card>
        <View style={[styles.row, { justifyContent: 'flex-start', marginBottom: 6 }]}>
          <Icon name="sparkles" size={18} color={colors.primary} />
          <Text style={[styles.h2, { marginBottom: 0, marginLeft: 8 }]}>AI provider</Text>
        </View>
        <Text style={[styles.muted, { marginBottom: 12 }]}>
          Used for photo scans, for SEFAZ pages the app can&apos;t read, and for automatic categories. Keys are stored
          encrypted on this phone only and sent only to the provider you pick.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
            <Chip key={p} label={PROVIDERS[p].label} on={provider === p} onPress={() => pick(p)} />
          ))}
        </View>
        {!PROVIDERS[provider].vision && (
          <Text style={[styles.muted, { marginBottom: 8 }]}>
            This provider can&apos;t read images, so photo scans need another provider. Categories and page reading work.
          </Text>
        )}
        <Input
          label="API key"
          value={apiKey}
          onChangeText={setApiKey}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Paste your key"
        />
        <Input
          label={`Model (default ${PROVIDERS[provider].defaultModel})`}
          value={model}
          onChangeText={setModel}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Button title="Save" icon="check" onPress={save} />
        <Button title="Test connection" icon="key" kind="secondary" onPress={test} loading={testing} disabled={!apiKey} />
      </Card>
    </ScrollView>
  );
}
