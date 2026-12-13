import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { PROVIDERS, Provider, getProviderConfig, loadAiSettings, saveAiSettings, testConnection } from '../lib/ai';
import { Button, Card, Input, colors, styles } from '../components/ui';

export default function SettingsScreen() {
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
        <Text style={styles.h2}>AI provider</Text>
        <Text style={[styles.muted, { marginBottom: 10 }]}>
          Used for photo scans, for SEFAZ pages the app can&apos;t read, and for automatic categories. Keys are stored
          encrypted on this phone only and sent only to the provider you pick.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
            <Pressable
              key={p}
              onPress={() => pick(p)}
              style={[styles.chip, provider === p && { backgroundColor: colors.primary, borderColor: colors.primary }]}
            >
              <Text style={{ color: provider === p ? '#fff' : colors.text }}>{PROVIDERS[p].label}</Text>
            </Pressable>
          ))}
        </View>
        {!PROVIDERS[provider].vision && (
          <Text style={[styles.muted, { marginBottom: 8 }]}>
            DeepSeek can&apos;t read images, so photo scans need Claude or OpenAI. Categories and page reading work.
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
        <Button title="Save" onPress={save} />
        <Button title="Test connection" kind="secondary" onPress={test} loading={testing} disabled={!apiKey} />
      </Card>
    </ScrollView>
  );
}
