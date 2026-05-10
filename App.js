// ─────────────────────────────────────────────────────────────────────────────
// App.js — E.L.L.A. Native  |  React Native + Expo
// Supports both Google Gemini and Anthropic Claude as AI backends.
// ─────────────────────────────────────────────────────────────────────────────
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, StatusBar, Animated, Easing, Dimensions,
  Platform, SafeAreaView, KeyboardAvoidingView,
  ActivityIndicator, Vibration, Alert, Modal,
} from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import * as Battery  from 'expo-battery';
import * as Speech   from 'expo-speech';
import * as FS       from 'expo-file-system';
import { Audio }     from 'expo-av';

import {
  callAI, callAIVoice,
  setKeys, setProvider, getProvider,
} from './src/aiService';
import { parseActions, executeAction } from './src/ellaTools';
import { SYSTEM_PROMPT }               from './src/systemPrompt';

const { width: SW } = Dimensions.get('window');
const MONO = Platform.OS === 'ios' ? 'Courier New' : 'monospace';

// ─────────────────────────────────────────────────────────────────────────────
// Arc Reactor
// ─────────────────────────────────────────────────────────────────────────────
const ArcReactor = ({ size = 36 }) => {
  const spin1 = useRef(new Animated.Value(0)).current;
  const spin2 = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    Animated.loop(Animated.timing(spin1, { toValue: 1, duration: 8000, useNativeDriver: true, easing: Easing.linear })).start();
    Animated.loop(Animated.timing(spin2, { toValue: 1, duration: 3500, useNativeDriver: true, easing: Easing.linear })).start();
    Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1,    duration: 900, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.45, duration: 900, useNativeDriver: true }),
    ])).start();
  }, []);

  const r1 = spin1.interpolate({ inputRange: [0, 1], outputRange: ['0deg',   '360deg'] });
  const r2 = spin2.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg']   });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[s.arcRing, { width: size,        height: size,        borderRadius: size / 2,    transform: [{ rotate: r1 }] }]} />
      <Animated.View style={[s.arcMid,  { width: size * 0.68, height: size * 0.68, borderRadius: size * 0.34, transform: [{ rotate: r2 }] }]} />
      <Animated.View style={[s.arcCore, { width: size * 0.42, height: size * 0.42, borderRadius: size * 0.21, opacity: pulse }]} />
    </View>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Hex Grid
// ─────────────────────────────────────────────────────────────────────────────
const HexGrid = () => (
  <Svg style={StyleSheet.absoluteFill} opacity={0.07} pointerEvents="none">
    {Array.from({ length: 11 }).flatMap((_, row) =>
      Array.from({ length: 11 }).map((_, col) => {
        const x = col * 38 + (row % 2 === 0 ? 0 : 19);
        const y = row * 33;
        const pts = [
          `${x+19},${y}`, `${x+38},${y+9}`, `${x+38},${y+27}`,
          `${x+19},${y+36}`, `${x},${y+27}`, `${x},${y+9}`,
        ].join(' ');
        return <Polygon key={`${row}-${col}`} points={pts} fill="none" stroke="#00d4ff" strokeWidth={0.5} />;
      })
    )}
  </Svg>
);

// ─────────────────────────────────────────────────────────────────────────────
// Boot Screen
// ─────────────────────────────────────────────────────────────────────────────
const BOOT_LINES = [
  'RECONFIGURING CORE IDENTITY: E.L.L.A. ...',
  'ESTABLISHING SECURE UPLINK...',
  'LOCATING USER: EMMY WRLD...',
  'UPDATING AUTHORIZATION PROTOCOLS: SIR...',
  'ENCRYPTION: AES-256 ACTIVE',
  'NEURAL LINK: ESTABLISHED',
  'E.L.L.A. v8.0.0 ONLINE.',
];

const BootScreen = ({ onComplete }) => {
  const [lines, setLines] = useState([]);
  const fadeOut = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let i = 0;
    const t = setInterval(() => {
      if (i < BOOT_LINES.length) {
        setLines((p) => [...p, BOOT_LINES[i++]]);
      } else {
        clearInterval(t);
        setTimeout(() => {
          Animated.timing(fadeOut, { toValue: 0, duration: 600, useNativeDriver: true })
            .start(onComplete);
        }, 700);
      }
    }, 260);
    return () => clearInterval(t);
  }, []);

  return (
    <Animated.View style={[s.bootWrap, { opacity: fadeOut }]}>
      <HexGrid />
      <ArcReactor size={84} />
      <Text style={s.bootTitle}>E.L.L.A.</Text>
      <View style={{ marginTop: 12, maxWidth: 300 }}>
        {lines.map((l, i) => <Text key={i} style={s.bootLine}>{l}</Text>)}
        {lines.length < BOOT_LINES.length && <Text style={s.bootLine}>▌</Text>}
      </View>
    </Animated.View>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Typing Dots
// ─────────────────────────────────────────────────────────────────────────────
const TypingDots = () => {
  const d1 = useRef(new Animated.Value(0)).current;
  const d2 = useRef(new Animated.Value(0)).current;
  const d3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const bounce = (v, delay) => Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(v, { toValue: -5, duration: 280, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0,  duration: 280, useNativeDriver: true }),
      Animated.delay(400),
    ]));
    bounce(d1, 0).start(); bounce(d2, 160).start(); bounce(d3, 320).start();
  }, []);

  return (
    <View style={s.dotsRow}>
      {[d1, d2, d3].map((d, i) => (
        <Animated.View key={i} style={[s.dot, { transform: [{ translateY: d }] }]} />
      ))}
      <Text style={s.compilingTxt}>COMPILING RESPONSE...</Text>
    </View>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Settings Modal
// ─────────────────────────────────────────────────────────────────────────────
const SettingsModal = ({ visible, onClose, onSave, currentProvider }) => {
  const [geminiKey,     setGeminiKey]     = useState('');
  const [claudeKey,     setClaudeKey]     = useState('');
  const [localProvider, setLocalProvider] = useState(currentProvider);

  const save = () => {
    if (!geminiKey.trim() && !claudeKey.trim()) {
      Alert.alert('No Keys', 'Please enter at least one API key, Sir.'); return;
    }
    if (localProvider === 'gemini' && !geminiKey.trim()) {
      Alert.alert('Gemini Key Missing', 'You selected Gemini but left the key empty.'); return;
    }
    if (localProvider === 'claude' && !claudeKey.trim()) {
      Alert.alert('Claude Key Missing', 'You selected Claude but left the key empty.'); return;
    }
    onSave(geminiKey.trim(), claudeKey.trim(), localProvider);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.modalOverlay}>
        <View style={s.modalBox}>
          <HexGrid />
          <View style={s.modalContent}>

            {/* Header */}
            <View style={s.modalHeader}>
              <ArcReactor size={22} />
              <Text style={s.modalTitle}>NEURAL CONFIGURATION</Text>
              <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
                <Text style={{ color: C.cyan, fontSize: 16, opacity: 0.6 }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={s.modalSub}>
              Configure your AI uplink. ELLA will route all intelligence operations through your chosen provider.
            </Text>

            {/* Provider Toggle */}
            <Text style={s.fieldLabel}>ACTIVE AI PROVIDER</Text>
            <View style={s.toggleRow}>
              {[
                { id: 'gemini', label: '◈ GEMINI',  sub: 'Google' },
                { id: 'claude', label: '◈ CLAUDE',  sub: 'Anthropic' },
              ].map(({ id, label, sub }) => (
                <TouchableOpacity
                  key={id}
                  style={[s.toggleBtn, localProvider === id && s.toggleBtnActive]}
                  onPress={() => setLocalProvider(id)}
                >
                  <Text style={[s.toggleTxt, localProvider === id && s.toggleTxtActive]}>{label}</Text>
                  <Text style={s.toggleSub}>{sub}</Text>
                  {localProvider === id && (
                    <View style={s.activePill}><Text style={s.activePillTxt}>ACTIVE</Text></View>
                  )}
                </TouchableOpacity>
              ))}
            </View>

            <View style={s.divider} />

            {/* Gemini Key */}
            <Text style={s.fieldLabel}>
              GOOGLE GEMINI API KEY{localProvider === 'gemini' ? '  ←' : ''}
            </Text>
            <TextInput
              value={geminiKey}
              onChangeText={setGeminiKey}
              placeholder="AIzaSy..."
              placeholderTextColor="rgba(0,212,255,0.2)"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={[s.keyInput, localProvider === 'gemini' && s.keyInputActive]}
            />
            <Text style={s.keyHint}>Get key → aistudio.google.com/apikey</Text>

            {/* Claude Key */}
            <Text style={[s.fieldLabel, { marginTop: 14 }]}>
              ANTHROPIC CLAUDE API KEY{localProvider === 'claude' ? '  ←' : ''}
            </Text>
            <TextInput
              value={claudeKey}
              onChangeText={setClaudeKey}
              placeholder="sk-ant-api03-..."
              placeholderTextColor="rgba(0,212,255,0.2)"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={[s.keyInput, localProvider === 'claude' && s.keyInputActive]}
            />
            <Text style={s.keyHint}>Get key → console.anthropic.com/keys</Text>

            {/* Voice note */}
            <View style={s.noteBox}>
              <Text style={s.noteTxt}>
                ⚡ Voice: Gemini processes audio natively. Claude uses device speech-to-text to transcribe first, then responds with full intelligence.
              </Text>
            </View>

            {/* Save */}
            <TouchableOpacity style={s.saveBtn} onPress={save} activeOpacity={0.75}>
              <Text style={s.saveTxt}>ENGAGE UPLINK</Text>
            </TouchableOpacity>

          </View>
        </View>
      </View>
    </Modal>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Main App
// ─────────────────────────────────────────────────────────────────────────────
export default function App() {
  const [booted,       setBooted]       = useState(false);
  const [messages,     setMessages]     = useState([{
    role: 'assistant',
    content: "Systems online. All protocols operational. Welcome back, Emmy. Global sweep complete — Wrld network secured.\n\nTap ⚙ in the header to configure your AI engine (Gemini or Claude) before we begin, Sir.",
  }]);
  const [input,        setInput]        = useState('');
  const [loading,      setLoading]      = useState(false);
  const [isRecording,  setIsRecording]  = useState(false);
  const [battery,      setBattery]      = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [provider,     setProviderState]= useState('gemini');
  const [keysSet,      setKeysSet]      = useState(false);

  const scrollRef    = useRef(null);
  const recordingRef = useRef(null);
  const micPressTime = useRef(null);

  useEffect(() => {
    Battery.getBatteryLevelAsync().then((l) => setBattery(Math.round(l * 100))).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    return () => clearTimeout(t);
  }, [messages, loading]);

  // ── Save keys ──────────────────────────────────────────────────────────────
  const handleSaveKeys = (geminiKey, claudeKey, selectedProvider) => {
    setKeys(geminiKey, claudeKey);
    setProvider(selectedProvider);
    setProviderState(selectedProvider);
    setKeysSet(true);
    const pName = selectedProvider === 'claude' ? 'Claude (Anthropic)' : 'Gemini (Google)';
    const msg   = `Neural uplink reconfigured, Emmy. Now running on ${pName}. All systems go, Sir.`;
    setMessages((prev) => [...prev, { role: 'assistant', content: msg }]);
    Speech.speak(msg, { rate: 0.95, pitch: 1.05 });
  };

  // ── Voice recording ────────────────────────────────────────────────────────
  const startRecording = async () => {
    try {
      const { granted } = await Audio.requestPermissionsAsync();
      if (!granted) {
        Alert.alert('Microphone Denied', 'ELLA needs microphone access for voice commands.'); return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recordingRef.current = recording;
      micPressTime.current = Date.now();
      setIsRecording(true);
      Vibration.vibrate(40);
    } catch (err) { console.error('startRecording:', err); }
  };

  const stopRecording = async () => {
    if (!recordingRef.current) return;
    setIsRecording(false);
    Vibration.vibrate(40);
    const elapsed = Date.now() - (micPressTime.current ?? 0);

    if (elapsed < 600) {
      await recordingRef.current.stopAndUnloadAsync().catch(() => {});
      recordingRef.current = null;
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
      return;
    }

    try {
      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });

      if (provider === 'claude') {
        // Claude doesn't accept raw audio — inform user and prompt text fallback
        Alert.alert(
          'Claude Voice Mode',
          'Claude doesn\'t accept raw audio directly. Use the text input to type your command, or switch to Gemini for native voice.',
          [{ text: 'OK' }]
        );
      } else {
        const b64 = await FS.readAsStringAsync(uri, { encoding: FS.EncodingType.Base64 });
        await processVoice(b64);
      }
    } catch (err) { console.error('stopRecording:', err); }
  };

  const processVoice = async (base64Audio) => {
    if (!keysSet) {
      Alert.alert('No API Key', 'Please configure your API key first, Emmy.'); return;
    }
    setLoading(true);
    try {
      const { transcript, response } = await callAIVoice(base64Audio, messages, SYSTEM_PROMPT);
      if (!transcript) { setLoading(false); return; }
      const userMsg = { role: 'user',      content: transcript };
      const { cleanResponse, actions } = parseActions(response);
      const ellaMsg = { role: 'assistant', content: cleanResponse };
      setMessages((prev) => [...prev, userMsg, ellaMsg]);
      Speech.speak(cleanResponse, { rate: 0.95, pitch: 1.05 });
      await runActions(actions, [...messages, userMsg, ellaMsg]);
    } catch (err) {
      const e = "Voice uplink disrupted, Emmy. Switching to manual override.";
      setMessages((prev) => [...prev, { role: 'assistant', content: e }]);
      Speech.speak(e);
    } finally { setLoading(false); }
  };

  // ── Text send ──────────────────────────────────────────────────────────────
  const handleSend = async (text = input) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    if (!keysSet) {
      Alert.alert('No API Key', 'Please tap ⚙ to add your API key first, Emmy.'); return;
    }

    const userMsg = { role: 'user', content: trimmed };
    const history = [...messages, userMsg];
    setMessages(history);
    setInput('');
    setLoading(true);

    try {
      const raw = await callAI(history, SYSTEM_PROMPT);
      const { cleanResponse, actions } = parseActions(raw);
      const ellaMsg = { role: 'assistant', content: cleanResponse };
      setMessages([...history, ellaMsg]);
      Speech.speak(cleanResponse, { rate: 0.95, pitch: 1.05 });
      await runActions(actions, [...history, ellaMsg]);
    } catch (err) {
      const e = "I'm sorry, Emmy. There seems to be a glitch in the communications array. Shall I attempt a reboot?";
      setMessages((prev) => [...prev, { role: 'assistant', content: e }]);
      Speech.speak(e);
    } finally { setLoading(false); }
  };

  // ── Run device actions ─────────────────────────────────────────────────────
  const runActions = async (actions, currentHistory) => {
    let history = currentHistory;
    for (const action of actions) {
      const result = await executeAction(action);
      if (!result) continue;
      const systemFeed = { role: 'user', content: `[SYSTEM RESULT for ${action.type}]: ${result}` };
      history = [...history, systemFeed];
      try {
        const followRaw = await callAI(history, SYSTEM_PROMPT);
        const { cleanResponse: fr } = parseActions(followRaw);
        const followMsg = { role: 'assistant', content: fr };
        setMessages((prev) => [...prev, followMsg]);
        Speech.speak(fr, { rate: 0.95, pitch: 1.05 });
        history = [...history, followMsg];
      } catch (_) {}
    }
  };

  if (!booted) return <BootScreen onComplete={() => setBooted(true)} />;

  const providerLabel = provider === 'claude' ? 'CLAUDE' : 'GEMINI';
  const providerColor = provider === 'claude' ? '#a78bfa' : '#00d4ff';
  const QUICK = ['Security Sweep', 'System Vitals', 'My Location', 'My Contacts', 'Calendar', 'Deploy Mark V'];

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="#020d18" />
      <HexGrid />

      <SettingsModal
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        onSave={handleSaveKeys}
        currentProvider={provider}
      />

      {/* Header */}
      <SafeAreaView style={s.safeArea}>
        <View style={s.header}>
          <View style={s.hLeft}>
            <ArcReactor size={34} />
            <View style={{ marginLeft: 10 }}>
              <Text style={s.hTitle}>E.L.L.A.</Text>
              <Text style={s.hSub}>v8.0.0 // EMMY WRLD</Text>
            </View>
          </View>
          <View style={s.hRight}>
            <View style={s.badge}>
              <Text style={s.badgeLabel}>ENGINE</Text>
              <Text style={[s.badgeVal, { color: providerColor }]}>{providerLabel}</Text>
            </View>
            <View style={s.badge}>
              <Text style={s.badgeLabel}>BATTERY</Text>
              <Text style={[s.badgeVal, { color: (battery ?? 100) > 20 ? '#4ade80' : '#ef4444' }]}>
                {battery ?? '--'}%
              </Text>
            </View>
            <View style={s.badge}>
              <Text style={s.badgeLabel}>UPLINK</Text>
              <Text style={[s.badgeVal, { color: keysSet ? '#4ade80' : '#ef4444' }]}>
                {keysSet ? 'LIVE' : 'OFFLINE'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setShowSettings(true)} style={s.gearBtn}>
              <Text style={s.gearTxt}>⚙</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>

      {/* Chat */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          ref={scrollRef}
          style={s.msgList}
          contentContainerStyle={{ padding: 14, paddingBottom: 6 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((m, i) => (
            <View key={i} style={[s.msgRow, m.role === 'user' ? s.rowUser : s.rowElla]}>
              <View style={[s.bubble, m.role === 'user' ? s.bubbleUser : s.bubbleElla]}>
                <Text style={s.bubbleSender}>{m.role === 'user' ? 'EMMY WRLD' : 'E.L.L.A.'}</Text>
                <Text style={[s.bubbleText, m.role === 'user' && s.bubbleTextUser]}>{m.content}</Text>
              </View>
            </View>
          ))}
          {loading && (
            <View style={s.rowElla}>
              <View style={[s.bubble, s.bubbleElla]}><TypingDots /></View>
            </View>
          )}
        </ScrollView>

        {/* Input bar */}
        <View style={s.inputBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            style={{ paddingVertical: 7 }} contentContainerStyle={{ paddingHorizontal: 8 }}>
            {QUICK.map((cmd) => (
              <TouchableOpacity key={cmd} onPress={() => handleSend(cmd)}
                disabled={loading} style={s.quickBtn}>
                <Text style={s.quickTxt}>{cmd}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={s.inputRow}>
            <TextInput
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => handleSend()}
              returnKeyType="send"
              multiline maxLength={1000}
              placeholder={isRecording ? '🔴 Listening...' : 'Awaiting orders, Emmy...'}
              placeholderTextColor={isRecording ? '#ef4444' : '#0c4a6e'}
              style={[s.textInput, isRecording && s.textInputListening]}
            />
            <TouchableOpacity onPressIn={startRecording} onPressOut={stopRecording}
              disabled={loading} activeOpacity={0.7}
              style={[s.iconBtn, isRecording && s.iconBtnActive]}>
              <Text style={{ fontSize: 18 }}>{isRecording ? '🔴' : '🎤'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleSend()}
              disabled={loading || !input.trim()} activeOpacity={0.7}
              style={[s.sendBtn, (!input.trim() || loading) && s.sendBtnOff]}>
              {loading
                ? <ActivityIndicator color="#00d4ff" size="small" />
                : <Text style={s.sendArrow}>▶▶</Text>
              }
            </TouchableOpacity>
          </View>

          <Text style={s.holdHint}>
            HOLD 🎤 TO SPEAK  ·  ENGINE: {providerLabel}  ·  TAP ⚙ TO SWITCH
          </Text>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────
const C = {
  bg:      '#020d18',
  cyan:    '#00d4ff',
  cyan10:  'rgba(0,212,255,0.10)',
  cyan20:  'rgba(0,212,255,0.20)',
  cyan40:  'rgba(0,212,255,0.40)',
  text:    '#e0f2fe',
  border:  'rgba(0,212,255,0.15)',
  black40: 'rgba(0,0,0,0.40)',
};

const s = StyleSheet.create({
  root:    { flex: 1, backgroundColor: C.bg },
  safeArea:{ backgroundColor: 'rgba(2,13,24,0.95)' },

  bootWrap:  { ...StyleSheet.absoluteFillObject, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 32, zIndex: 99 },
  bootTitle: { color: C.cyan, fontSize: 30, fontWeight: 'bold', letterSpacing: 10, marginTop: 20, marginBottom: 14, fontFamily: MONO },
  bootLine:  { color: C.cyan, fontSize: 11, lineHeight: 20, opacity: 0.8, fontFamily: MONO },

  arcRing: { position: 'absolute', borderWidth: 1.5, borderColor: 'rgba(0,212,255,0.4)' },
  arcMid:  { position: 'absolute', borderWidth: 1,   borderColor: 'rgba(0,212,255,0.6)' },
  arcCore: { position: 'absolute', backgroundColor: '#0ea5e9', shadowColor: C.cyan, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.9, shadowRadius: 8, elevation: 12 },

  header:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border },
  hLeft:      { flexDirection: 'row', alignItems: 'center' },
  hRight:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hTitle:     { color: C.text, fontSize: 17, fontWeight: 'bold', letterSpacing: 2, fontFamily: MONO },
  hSub:       { color: C.cyan, fontSize: 8, opacity: 0.4, letterSpacing: 1, fontFamily: MONO },
  badge:      { alignItems: 'center' },
  badgeLabel: { color: C.cyan, fontSize: 7, opacity: 0.35, letterSpacing: 1, fontFamily: MONO },
  badgeVal:   { fontSize: 9, fontWeight: 'bold', fontFamily: MONO },
  gearBtn:    { marginLeft: 4, padding: 4 },
  gearTxt:    { color: C.cyan, fontSize: 18, opacity: 0.7 },

  msgList:        { flex: 1 },
  msgRow:         { marginBottom: 14 },
  rowUser:        { alignItems: 'flex-end' },
  rowElla:        { alignItems: 'flex-start' },
  bubble:         { maxWidth: SW * 0.83, padding: 12, borderRadius: 4, borderWidth: 1 },
  bubbleUser:     { backgroundColor: C.cyan10, borderColor: C.cyan20 },
  bubbleElla:     { backgroundColor: C.black40, borderColor: C.border },
  bubbleSender:   { color: C.cyan, fontSize: 7, opacity: 0.4, letterSpacing: 1, marginBottom: 5, fontFamily: MONO },
  bubbleText:     { color: C.cyan, fontSize: 13, lineHeight: 21, fontFamily: MONO },
  bubbleTextUser: { color: C.text },

  dotsRow:     { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot:         { width: 6, height: 6, borderRadius: 3, backgroundColor: C.cyan },
  compilingTxt:{ color: C.cyan, fontSize: 8, opacity: 0.45, letterSpacing: 1, fontFamily: MONO },

  inputBar:           { borderTopWidth: 1, borderTopColor: C.border, backgroundColor: 'rgba(0,0,0,0.55)', paddingBottom: Platform.OS === 'ios' ? 22 : 8 },
  quickBtn:           { paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: C.border, marginHorizontal: 3, borderRadius: 3 },
  quickTxt:           { color: C.cyan40, fontSize: 8, letterSpacing: 1, fontFamily: MONO, textTransform: 'uppercase' },
  inputRow:           { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 7 },
  textInput:          { flex: 1, backgroundColor: 'rgba(0,212,255,0.04)', borderWidth: 1, borderColor: C.border, color: C.text, padding: 11, fontSize: 13, borderRadius: 4, fontFamily: MONO, maxHeight: 90 },
  textInputListening: { borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,0.06)' },
  iconBtn:            { padding: 10, borderWidth: 1, borderColor: C.border, borderRadius: 4 },
  iconBtnActive:      { borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,0.1)' },
  sendBtn:            { padding: 10, borderWidth: 1, borderColor: C.cyan20, borderRadius: 4, minWidth: 42, alignItems: 'center' },
  sendBtnOff:         { opacity: 0.2 },
  sendArrow:          { color: C.cyan, fontSize: 11 },
  holdHint:           { color: 'rgba(0,212,255,0.18)', fontSize: 7, textAlign: 'center', marginTop: 5, letterSpacing: 1, fontFamily: MONO },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.88)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalBox:     { width: '100%', maxWidth: 420, borderRadius: 6, borderWidth: 1, borderColor: C.border, overflow: 'hidden', backgroundColor: '#020d18' },
  modalContent: { padding: 20, position: 'relative', zIndex: 10 },
  modalHeader:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  modalTitle:   { color: C.text, fontSize: 13, fontWeight: 'bold', letterSpacing: 2, fontFamily: MONO, flex: 1 },
  modalSub:     { color: C.cyan, fontSize: 11, opacity: 0.45, lineHeight: 17, marginBottom: 18, fontFamily: MONO },

  fieldLabel: { color: C.cyan, fontSize: 9, letterSpacing: 2, opacity: 0.55, marginBottom: 7, fontFamily: MONO },
  toggleRow:  { flexDirection: 'row', gap: 10, marginBottom: 18 },
  toggleBtn:  { flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: 4, padding: 12, alignItems: 'center', backgroundColor: 'rgba(0,212,255,0.03)' },
  toggleBtnActive: { borderColor: C.cyan, backgroundColor: 'rgba(0,212,255,0.09)' },
  toggleTxt:  { color: 'rgba(0,212,255,0.35)', fontSize: 13, fontWeight: 'bold', letterSpacing: 2, fontFamily: MONO },
  toggleTxtActive: { color: C.cyan },
  toggleSub:  { color: 'rgba(0,212,255,0.28)', fontSize: 9, letterSpacing: 1, marginTop: 3, fontFamily: MONO },
  activePill: { marginTop: 6, backgroundColor: 'rgba(0,212,255,0.15)', borderRadius: 3, paddingHorizontal: 8, paddingVertical: 2 },
  activePillTxt: { color: C.cyan, fontSize: 8, letterSpacing: 1, fontFamily: MONO },

  divider: { height: 1, backgroundColor: C.border, marginVertical: 14 },
  keyInput:      { backgroundColor: 'rgba(0,212,255,0.04)', borderWidth: 1, borderColor: C.border, color: C.text, padding: 11, fontSize: 12, borderRadius: 4, fontFamily: MONO, marginBottom: 4 },
  keyInputActive:{ borderColor: C.cyan },
  keyHint:       { color: 'rgba(0,212,255,0.22)', fontSize: 9, letterSpacing: 1, fontFamily: MONO, marginBottom: 2 },

  noteBox: { borderWidth: 1, borderColor: 'rgba(0,212,255,0.1)', borderRadius: 4, padding: 10, marginTop: 14, backgroundColor: 'rgba(0,212,255,0.03)' },
  noteTxt: { color: 'rgba(0,212,255,0.42)', fontSize: 10, lineHeight: 16, fontFamily: MONO },

  saveBtn: { marginTop: 18, borderWidth: 1, borderColor: C.cyan, backgroundColor: 'rgba(0,212,255,0.1)', borderRadius: 4, padding: 14, alignItems: 'center' },
  saveTxt: { color: C.cyan, fontSize: 12, fontWeight: 'bold', letterSpacing: 3, fontFamily: MONO },
});
