const sensorModel = require('../models/sensorModel');
const { broadcastReadingCreated } = require('../events/readingsStream');

const toFiniteNumber = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const mapTtnMessageToReading = (payload) => {
  const decoded = payload?.uplink_message?.decoded_payload || payload || {};
  const deviceId = payload?.end_device_ids?.device_id ?? decoded.device_id;
  const receivedAt = payload?.received_at || new Date().toISOString();

  if (!deviceId) {
    return null;
  }

  return {
    device_id: String(deviceId),
    name: decoded.name || String(deviceId),
    status: decoded.status || 'normal',
    lastUpdated: receivedAt,
    methane: toFiniteNumber(decoded.methane ?? decoded.ch4) ?? 0,
    h2s: toFiniteNumber(decoded.h2s) ?? 0,
    voc: toFiniteNumber(decoded.voc ?? decoded.vocs ?? decoded.voc_load) ?? 0,
    nox: toFiniteNumber(decoded.nox) ?? 0,
    temperature: toFiniteNumber(decoded.temperature ?? decoded.temp) ?? 0,
    humidity: toFiniteNumber(decoded.humidity) ?? 0,
    lat: toFiniteNumber(decoded.lat) ?? 0,
    lng: toFiniteNumber(decoded.lng) ?? 0,
  };
};

const startTtnMqttClient = () => {
  const enabled = process.env.TTN_MQTT_ENABLED === 'true';
  if (!enabled) {
    console.log('[TTN MQTT] Disabled. Set TTN_MQTT_ENABLED=true to enable.');
    return null;
  }

  let mqtt;
  try {
    mqtt = require('mqtt');
  } catch (error) {
    console.error('[TTN MQTT] mqtt dependency is missing. Run: npm install mqtt');
    return null;
  }

  const host = process.env.TTN_MQTT_HOST || 'nam1.cloud.thethings.network';
  const port = Number(process.env.TTN_MQTT_PORT || 1883);
  const username = process.env.TTN_MQTT_USERNAME;
  const password = process.env.TTN_MQTT_PASSWORD;
  const appId = process.env.TTN_APP_ID;
  const topic = process.env.TTN_MQTT_TOPIC || (appId ? `v3/${appId}@ttn/devices/+/up` : null);

  if (!username || !password || !topic) {
    console.error('[TTN MQTT] Missing required env vars. Check TTN_MQTT_USERNAME, TTN_MQTT_PASSWORD, and TTN_MQTT_TOPIC/TTN_APP_ID.');
    return null;
  }

  const protocol = port === 8883 ? 'mqtts' : 'mqtt';
  const url = `${protocol}://${host}:${port}`;

  const client = mqtt.connect(url, {
    username,
    password,
    reconnectPeriod: 5000,
    connectTimeout: 30_000,
  });

  client.on('connect', () => {
    console.log(`[TTN MQTT] Connected to ${host}:${port}`);
    client.subscribe(topic, (err) => {
      if (err) {
        console.error('[TTN MQTT] Subscribe failed:', err.message);
        return;
      }
      console.log(`[TTN MQTT] Subscribed to topic: ${topic}`);
    });
  });

  client.on('reconnect', () => {
    console.log('[TTN MQTT] Reconnecting...');
  });

  client.on('error', (err) => {
    console.error('[TTN MQTT] Error:', err.message);
  });

  client.on('message', async (_, message) => {
    try {
      const text = message.toString();
      const payload = JSON.parse(text);
      const reading = mapTtnMessageToReading(payload);

      if (!reading) {
        console.warn('[TTN MQTT] Ignored message without device_id');
        return;
      }

      const saved = await sensorModel.insertReading(reading);
      broadcastReadingCreated(saved);
      console.log(`[TTN MQTT] Saved reading from device ${saved.device_id}`);
    } catch (error) {
      console.error('[TTN MQTT] Failed to process message:', error.message);
    }
  });

  return client;
};

module.exports = {
  startTtnMqttClient,
};
