import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

// The web build is loaded with this as its document origin instead of file://.
// A real https origin is what makes localStorage behave as it does in Safari, so the
// app keeps its games and settings across relaunch. Nothing is fetched from this host:
// the HTML itself is passed to the WebView directly.
const APP_ORIGIN = 'https://bridge-game-coach.local/';
const GREEN = '#1e7a2a';

export default function App() {
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const asset = Asset.fromModule(require('./assets/index.html'));
        await asset.downloadAsync();
        const uri = asset.localUri ?? asset.uri;
        const text = await FileSystem.readAsStringAsync(uri);
        if (!cancelled) setHtml(text);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Everything that is not the game itself leaves the app: the tutorial video and the
  // bug-report mail open in Safari and Mail instead of taking over the WebView.
  const onShouldStartLoadWithRequest = useCallback((request: ShouldStartLoadRequest) => {
    const { url } = request;
    if (
      url.startsWith(APP_ORIGIN) ||
      url.startsWith('about:') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      return true;
    }
    Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar style="light" />
        <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
          {error ? (
            <View style={styles.center}>
              <Text style={styles.errorTitle}>The app could not open its web build</Text>
              <Text style={styles.errorBody}>{error}</Text>
            </View>
          ) : html ? (
            <WebView
              style={styles.web}
              source={{ html, baseUrl: APP_ORIGIN }}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
              javaScriptEnabled
              domStorageEnabled
              allowsInlineMediaPlayback
              setSupportMultipleWindows={false}
              contentInsetAdjustmentBehavior="never"
              automaticallyAdjustContentInsets={false}
              containerStyle={styles.webContainer}
              startInLoadingState
              renderLoading={() => (
                <View style={styles.center}>
                  <ActivityIndicator color="#ffffff" />
                </View>
              )}
            />
          ) : (
            <View style={styles.center}>
              <ActivityIndicator color="#ffffff" />
            </View>
          )}
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: GREEN },
  safe: { flex: 1, backgroundColor: GREEN },
  web: { flex: 1, backgroundColor: GREEN },
  webContainer: { flex: 1, backgroundColor: GREEN },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: GREEN },
  errorTitle: { color: '#ffffff', fontSize: 18, fontWeight: 'bold', textAlign: 'center', marginBottom: 12 },
  errorBody: { color: '#ffffff', fontSize: 14, textAlign: 'center' },
});
