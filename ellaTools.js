// ─────────────────────────────────────────────────────────────────────────────
// src/ellaTools.js
// Parses <ACTION> blocks from ELLA's responses and executes real device actions
// ─────────────────────────────────────────────────────────────────────────────

import * as Contacts  from 'expo-contacts';
import * as SMS       from 'expo-sms';
import * as Location  from 'expo-location';
import * as Battery   from 'expo-battery';
import * as Device    from 'expo-device';
import * as Calendar  from 'expo-calendar';
import { Linking, Platform } from 'react-native';

// ── Strip ACTION tags from ELLA response & collect action objects ─────────────
export const parseActions = (response) => {
  const regex   = /<ACTION>([\s\S]*?)<\/ACTION>/g;
  const actions = [];
  let match;

  while ((match = regex.exec(response)) !== null) {
    try { actions.push(JSON.parse(match[1].trim())); } catch (_) {}
  }

  const cleanResponse = response
    .replace(/<ACTION>[\s\S]*?<\/ACTION>/g, '')
    .trim();

  return { cleanResponse, actions };
};

// ── Execute a single action object, return a string result ───────────────────
export const executeAction = async (action) => {
  try {
    switch (action.type) {

      // ── Contacts ────────────────────────────────────────────────────────────
      case 'GET_CONTACTS': {
        const { status } = await Contacts.requestPermissionsAsync();
        if (status !== 'granted') return 'Contacts permission denied.';
        const { data } = await Contacts.getContactsAsync({
          fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails],
        });
        const contacts = data.slice(0, 40).map((c) => ({
          name:  c.name,
          phone: c.phoneNumbers?.[0]?.number ?? null,
          email: c.emails?.[0]?.email        ?? null,
        }));
        return JSON.stringify(contacts);
      }

      case 'SEARCH_CONTACT': {
        const { status } = await Contacts.requestPermissionsAsync();
        if (status !== 'granted') return 'Contacts permission denied.';
        const { data } = await Contacts.getContactsAsync({
          fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
          name:   action.name,
        });
        if (!data.length) return `No contact found matching "${action.name}".`;
        return JSON.stringify(
          data.slice(0, 5).map((c) => ({
            name:  c.name,
            phone: c.phoneNumbers?.[0]?.number ?? null,
          }))
        );
      }

      // ── Calls & SMS ──────────────────────────────────────────────────────────
      case 'MAKE_CALL': {
        const url = `tel:${action.number.replace(/\s/g, '')}`;
        const ok  = await Linking.canOpenURL(url);
        if (!ok) return 'Device cannot make calls.';
        await Linking.openURL(url);
        return `Initiating call to ${action.number}`;
      }

      case 'SEND_SMS': {
        const available = await SMS.isAvailableAsync();
        if (!available) return 'SMS not available on this device.';
        const numbers = Array.isArray(action.numbers) ? action.numbers : [action.number];
        await SMS.sendSMSAsync(numbers, action.message ?? '');
        return `SMS composed for ${numbers.join(', ')}`;
      }

      // ── WhatsApp ─────────────────────────────────────────────────────────────
      case 'WHATSAPP_MESSAGE': {
        const num = (action.number ?? '').replace(/[^0-9+]/g, '');
        const url = `whatsapp://send?phone=${num}&text=${encodeURIComponent(action.message ?? '')}`;
        const ok  = await Linking.canOpenURL(url);
        if (!ok) return 'WhatsApp is not installed on this device.';
        await Linking.openURL(url);
        return `Opening WhatsApp chat for ${num}`;
      }

      case 'WHATSAPP_CALL': {
        const num = (action.number ?? '').replace(/[^0-9+]/g, '');
        // Try voice call URL first; fall back to chat URL
        const callUrl = `whatsapp://call?phone=${num}`;
        const chatUrl = `whatsapp://send?phone=${num}`;
        const ok = await Linking.canOpenURL(chatUrl);
        if (!ok) return 'WhatsApp is not installed on this device.';
        await Linking.openURL(callUrl).catch(() => Linking.openURL(chatUrl));
        return `Opening WhatsApp call for ${num}`;
      }

      // ── Location ─────────────────────────────────────────────────────────────
      case 'GET_LOCATION': {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return 'Location permission denied.';
        const loc  = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const [addr] = await Location.reverseGeocodeAsync(loc.coords);
        return JSON.stringify({
          lat: loc.coords.latitude.toFixed(5),
          lng: loc.coords.longitude.toFixed(5),
          address: [addr?.street, addr?.city, addr?.region, addr?.country]
            .filter(Boolean).join(', '),
        });
      }

      case 'OPEN_MAPS': {
        const query = encodeURIComponent(action.query ?? '');
        const url   = Platform.OS === 'ios'
          ? `maps:?q=${query}`
          : `geo:0,0?q=${query}`;
        await Linking.openURL(url);
        return `Maps opened for: ${action.query}`;
      }

      // ── Device status ────────────────────────────────────────────────────────
      case 'GET_BATTERY': {
        const level = await Battery.getBatteryLevelAsync();
        const state = await Battery.getBatteryStateAsync();
        const stateMap = { 0: 'Unknown', 1: 'Discharging', 2: 'Charging', 3: 'Full' };
        return `Battery: ${Math.round(level * 100)}% — ${stateMap[state] ?? 'Unknown'}`;
      }

      case 'GET_DEVICE_INFO': {
        return JSON.stringify({
          brand:      Device.brand,
          model:      Device.modelName,
          os:         Device.osName,
          osVersion:  Device.osVersion,
          type:       Device.deviceType === 1 ? 'Phone' : 'Tablet',
          totalMemGB: Device.totalMemory
            ? `${(Device.totalMemory / 1e9).toFixed(1)} GB`
            : 'Unknown',
        });
      }

      // ── Calendar ─────────────────────────────────────────────────────────────
      case 'GET_CALENDAR': {
        const { status } = await Calendar.requestCalendarPermissionsAsync();
        if (status !== 'granted') return 'Calendar permission denied.';
        const cals  = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
        const now   = new Date();
        const later = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        const events = await Calendar.getEventsAsync(
          cals.map((c) => c.id),
          now,
          later
        );
        if (!events.length) return 'No events in the next 7 days.';
        return JSON.stringify(
          events.slice(0, 12).map((e) => ({
            title:    e.title,
            start:    e.startDate,
            location: e.location || null,
          }))
        );
      }

      case 'ADD_CALENDAR_EVENT': {
        const { status } = await Calendar.requestCalendarPermissionsAsync();
        if (status !== 'granted') return 'Calendar permission denied.';
        const cals     = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
        const writable = cals.find((c) => c.allowsModifications);
        if (!writable) return 'No writable calendar found.';
        const start = new Date(action.startDate);
        const end   = action.endDate
          ? new Date(action.endDate)
          : new Date(start.getTime() + 60 * 60 * 1000);
        await Calendar.createEventAsync(writable.id, {
          title:     action.title  ?? 'ELLA Event',
          startDate: start,
          endDate:   end,
          location:  action.location ?? '',
          notes:     action.notes    ?? '',
        });
        return `Event "${action.title}" added to calendar.`;
      }

      // ── Web & email ──────────────────────────────────────────────────────────
      case 'WEB_SEARCH': {
        const url = `https://www.google.com/search?q=${encodeURIComponent(action.query ?? '')}`;
        await Linking.openURL(url);
        return `Browser opened for: ${action.query}`;
      }

      case 'SEND_EMAIL': {
        const url =
          `mailto:${action.to ?? ''}` +
          `?subject=${encodeURIComponent(action.subject ?? '')}` +
          `&body=${encodeURIComponent(action.body ?? '')}`;
        await Linking.openURL(url);
        return `Email client opened for ${action.to}`;
      }

      case 'OPEN_URL': {
        await Linking.openURL(action.url);
        return `Opened: ${action.url}`;
      }

      default:
        return null; // Unknown action — silently skip
    }
  } catch (err) {
    return `Action failed: ${err.message}`;
  }
};
