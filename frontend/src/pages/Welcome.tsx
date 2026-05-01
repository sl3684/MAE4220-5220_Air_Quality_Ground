import { PageContainer } from '@ant-design/pro-components';
import {
  Button,
  Card,
  Col,
  InputNumber,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { history } from '@umijs/max';
import type { LatLngExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { buildApiUrl } from '@/utils/apiBase';
import { formatDateTimeInUserTimeZone, getUserTimeZone } from '@/utils/time';

type SensorStatus = 'normal' | 'warning' | 'alert' | 'offline';

type Sensor = {
  id: string;
  name: string;
  status: SensorStatus;
  lastUpdated: string;
  methane: number;
  h2s: number;
  voc: number;
  nox: number;
  temperature: number;
  humidity: number;
  lat: number;
  lng: number;
};

type ApiReading = {
  id: number;
  device_id: string;
  name: string | null;
  status: SensorStatus | null;
  methane: number | null;
  h2s: number | null;
  voc: number | null;
  nox: number | null;
  temperature: number | null;
  humidity: number | null;
  lat: number | null;
  lng: number | null;
  created_at: string;
};

type ApiResponse = {
  message: string;
  data: ApiReading[];
};
type TrendMetric = 'methane' | 'h2s' | 'voc' | 'nox' | 'temperature' | 'humidity';

type DeviceProfileResponse = {
  message: string;
  data: {
    device_id: string;
    display_name: string;
    profile_lat: number | null;
    profile_lng: number | null;
  };
};

const GENEVA_CENTER: LatLngExpression = [42.8689, -76.9850];
const NON_ADMIN_HISTORY_MAX_HOURS = 24;
const TREND_WINDOW_HOURS = 24;

const MapFocusController: React.FC<{ lat: number; lng: number; focusSeq: number }> = ({
  lat,
  lng,
  focusSeq,
}) => {
  const map = useMap();

  useEffect(() => {
    map.flyTo([lat, lng], Math.max(map.getZoom(), 15), {
      animate: true,
      duration: 0.8,
    });
  }, [lat, lng, map, focusSeq]);

  return null;
};

function markerColor(status: SensorStatus): string {
  switch (status) {
    case 'normal':
      return '#52c41a';
    case 'warning':
      return '#fa8c16';
    case 'alert':
      return '#f5222d';
    case 'offline':
      return '#8c8c8c';
    default:
      return '#8c8c8c';
  }
}

function statusTagProps(status: SensorStatus): { color: string; children: string } {
  switch (status) {
    case 'normal':
      return { color: 'success', children: 'Normal' };
    case 'warning':
      return { color: 'warning', children: 'Warning' };
    case 'alert':
      return { color: 'error', children: 'Alert' };
    case 'offline':
      return { color: 'default', children: 'Offline' };
    default:
      return { color: 'default', children: status };
  }
}

const Welcome: React.FC = () => {
  const userTimeZone = useMemo(() => getUserTimeZone(), []);
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [focusSeq, setFocusSeq] = useState(0);
  const [historyRows, setHistoryRows] = useState<ApiReading[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyDeviceId, setHistoryDeviceId] = useState<string | null>(null);
  const [historyHours, setHistoryHours] = useState<number>(24);
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('methane');
  const [trendRows, setTrendRows] = useState<ApiReading[]>([]);
  const [trendLoading, setTrendLoading] = useState(false);

  const escapeCsvValue = useCallback((value: string | number | null | undefined) => {
    if (value === null || value === undefined) return '';
    const text = String(value);
    if (text.includes('"') || text.includes(',') || text.includes('\n')) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  }, []);

  const loadReadings = useCallback(async () => {
    try {
      const response = await fetch(buildApiUrl('/api/readings'));
      if (!response.ok) {
        throw new Error(`Failed to fetch readings: ${response.status}`);
      }

      const payload = (await response.json()) as ApiResponse;
      const latestByDevice = new Map<string, ApiReading>();
      payload.data.forEach((item) => {
        if (!item.device_id || item.lat === null || item.lng === null) return;
        const prev = latestByDevice.get(item.device_id);
        if (!prev || new Date(item.created_at).getTime() > new Date(prev.created_at).getTime()) {
          latestByDevice.set(item.device_id, item);
        }
      });

      const baseSensors: Sensor[] = Array.from(latestByDevice.values()).map((item) => ({
        id: item.device_id,
        name: item.name ?? item.device_id,
        status: item.status ?? 'offline',
        lastUpdated: item.created_at,
        methane: item.methane ?? 0,
        h2s: item.h2s ?? 0,
        voc: item.voc ?? 0,
        nox: item.nox ?? 0,
        temperature: item.temperature ?? 0,
        humidity: item.humidity ?? 0,
        lat: item.lat ?? GENEVA_CENTER[0],
        lng: item.lng ?? GENEVA_CENTER[1],
      }));

      const mergedSensors = await Promise.all(
        baseSensors.map(async (sensor) => {
          try {
            const profileRes = await fetch(
              buildApiUrl(`/api/devices/${encodeURIComponent(sensor.id)}/profile`),
            );
            if (!profileRes.ok) {
              return sensor;
            }
            const profilePayload = (await profileRes.json()) as DeviceProfileResponse;
            const displayName = profilePayload.data.display_name?.trim();
            const profileLat = profilePayload.data.profile_lat;
            const profileLng = profilePayload.data.profile_lng;

            return {
              ...sensor,
              name: displayName || sensor.name,
              lat: typeof profileLat === 'number' ? profileLat : sensor.lat,
              lng: typeof profileLng === 'number' ? profileLng : sensor.lng,
            };
          } catch {
            return sensor;
          }
        }),
      );

      setSensors(mergedSensors);
      setFetchError(null);
    } catch (error) {
      setFetchError(error instanceof Error ? error.message : 'Failed to fetch readings');
    }
  }, []);

  useEffect(() => {
    loadReadings();
  }, [loadReadings]);

  useEffect(() => {
    const eventSource = new EventSource(buildApiUrl('/api/readings/stream'));

    eventSource.addEventListener('connected', () => {
      setStreamConnected(true);
    });

    eventSource.addEventListener('reading-created', () => {
      loadReadings();
    });

    eventSource.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      eventSource.close();
      setStreamConnected(false);
    };
  }, [loadReadings]);

  useEffect(() => {
    if (selectedId && !sensors.some((sensor) => sensor.id === selectedId)) {
      setSelectedId(null);
    }
  }, [selectedId, sensors]);

  useEffect(() => {
    if (!historyDeviceId && sensors.length > 0) {
      setHistoryDeviceId(sensors[0].id);
    }
  }, [historyDeviceId, sensors]);

  useEffect(() => {
    if (!selectedId && sensors.length > 0) {
      setSelectedId(sensors[0].id);
    }
  }, [selectedId, sensors]);

  const selected = useMemo(
    () => sensors.find((s) => s.id === selectedId) ?? null,
    [selectedId, sensors],
  );

  const focusSensorOnMap = useCallback((sensorId: string) => {
    setSelectedId(sensorId);
    setFocusSeq((prev) => prev + 1);
  }, []);

  const columns: ColumnsType<Sensor> = useMemo(
    () => [
      { title: 'Device ID', dataIndex: 'id', key: 'id' },
      { title: 'Device Name', dataIndex: 'name', key: 'name' },
      {
        title: 'Status',
        key: 'status',
        render: (_, row) => <Tag {...statusTagProps(row.status)} />,
      },
      { title: 'CH4 (ppm)', dataIndex: 'methane', key: 'methane' },
      { title: 'Temp (C)', dataIndex: 'temperature', key: 'temperature' },
      {
        title: 'Last Updated',
        dataIndex: 'lastUpdated',
        key: 'lastUpdated',
        render: (value: string) => formatDateTimeInUserTimeZone(value),
      },
      {
        title: 'Map',
        key: 'map',
        render: (_, row) => (
          <Button size="small" onClick={() => focusSensorOnMap(row.id)}>
            Locate on Map
          </Button>
        ),
      },
    ],
    [focusSensorOnMap],
  );

  const historyColumns: ColumnsType<ApiReading> = useMemo(
    () => [
      {
        title: 'Time',
        dataIndex: 'created_at',
        key: 'created_at',
        render: (value: string) => formatDateTimeInUserTimeZone(value),
      },
      { title: 'CH4 (ppm)', dataIndex: 'methane', key: 'methane' },
      { title: 'H2S (ppm)', dataIndex: 'h2s', key: 'h2s' },
      { title: 'VOC (ppb)', dataIndex: 'voc', key: 'voc' },
      { title: 'NOx (ppb)', dataIndex: 'nox', key: 'nox' },
      { title: 'Temp (C)', dataIndex: 'temperature', key: 'temperature' },
      { title: 'Humidity (%)', dataIndex: 'humidity', key: 'humidity' },
    ],
    [],
  );

  const handleQueryHistory = useCallback(async () => {
    if (!historyDeviceId) {
      message.warning('Please select a device first');
      return;
    }

    const safeHours = Math.max(1, Math.min(NON_ADMIN_HISTORY_MAX_HOURS, historyHours || 24));
    if (safeHours !== historyHours) {
      setHistoryHours(safeHours);
      message.info(`Non-admin history window is limited to ${NON_ADMIN_HISTORY_MAX_HOURS} hours`);
    }

    setHistoryLoading(true);
    try {
      const response = await fetch(
        buildApiUrl(
          `/api/readings?device_id=${encodeURIComponent(historyDeviceId)}&hours=${safeHours}`,
        ),
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch history: ${response.status}`);
      }
      const payload = (await response.json()) as ApiResponse;
      setHistoryRows(payload.data);
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Failed to fetch history');
    } finally {
      setHistoryLoading(false);
    }
  }, [historyDeviceId, historyHours]);

  const handleExportHistory = useCallback(() => {
    if (!historyDeviceId || historyRows.length === 0) {
      message.warning('No data to export');
      return;
    }

    const headers = [
      'utc_time',
      'local_time',
      'device_id',
      'methane',
      'h2s',
      'voc',
      'nox',
      'temperature',
      'humidity',
      'lat',
      'lng',
    ];

    const lines = historyRows.map((row) => {
      const parsed = row.created_at ? new Date(row.created_at) : null;
      const utcTime = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : '';
      const localTime = formatDateTimeInUserTimeZone(row.created_at);
      return [
        escapeCsvValue(utcTime),
        escapeCsvValue(localTime),
        escapeCsvValue(row.device_id),
        escapeCsvValue(row.methane),
        escapeCsvValue(row.h2s),
        escapeCsvValue(row.voc),
        escapeCsvValue(row.nox),
        escapeCsvValue(row.temperature),
        escapeCsvValue(row.humidity),
        escapeCsvValue(row.lat),
        escapeCsvValue(row.lng),
      ].join(',');
    });

    const csvContent = [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const fileTime = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `${historyDeviceId}_last24h_${fileTime}.csv`;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
    message.success('History data exported');
  }, [escapeCsvValue, historyDeviceId, historyRows]);

  useEffect(() => {
    const loadTrend = async () => {
      if (!selectedId) {
        setTrendRows([]);
        return;
      }
      setTrendLoading(true);
      try {
        const response = await fetch(
          buildApiUrl(
            `/api/readings?device_id=${encodeURIComponent(selectedId)}&hours=${TREND_WINDOW_HOURS}`,
          ),
        );
        if (!response.ok) {
          throw new Error(`Failed to fetch trend: ${response.status}`);
        }
        const payload = (await response.json()) as ApiResponse;
        const sorted = [...payload.data].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
        );
        setTrendRows(sorted);
      } catch {
        setTrendRows([]);
      } finally {
        setTrendLoading(false);
      }
    };
    loadTrend();
  }, [selectedId]);

  const trendConfig = useMemo(() => {
    const labels: Record<TrendMetric, string> = {
      methane: 'CH4',
      h2s: 'H2S',
      voc: 'VOC',
      nox: 'NOx',
      temperature: 'Temp',
      humidity: 'Humidity',
    };
    const units: Record<TrendMetric, string> = {
      methane: 'ppm',
      h2s: 'ppm',
      voc: 'ppb',
      nox: 'ppb',
      temperature: 'C',
      humidity: '%',
    };
    return { label: labels[trendMetric], unit: units[trendMetric] };
  }, [trendMetric]);

  const trendSeries = useMemo(() => {
    return trendRows.map((row) => {
      const numeric = Number(row[trendMetric]);
      return {
        time: row.created_at,
        value: Number.isFinite(numeric) ? numeric : 0,
      };
    });
  }, [trendRows, trendMetric]);

  const trendPoints = useMemo(() => {
    const width = 760;
    const height = 180;
    const padLeft = 48;
    const padRight = 16;
    const padTop = 16;
    const padBottom = 28;
    if (trendSeries.length === 0) {
      return { polyline: '', circles: [] as Array<{ x: number; y: number; time: string; value: number }> };
    }
    const values = trendSeries.map((item) => item.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const plotWidth = width - padLeft - padRight;
    const plotHeight = height - padTop - padBottom;
    const stepX = trendSeries.length > 1 ? plotWidth / (trendSeries.length - 1) : 0;
    const circles = trendSeries.map((item, index) => {
      const x = padLeft + index * stepX;
      const y = height - padBottom - ((item.value - min) / range) * plotHeight;
      return { x, y, time: item.time, value: item.value };
    });
    const polyline = circles.map((p) => `${p.x},${p.y}`).join(' ');
    return { polyline, circles };
  }, [trendSeries]);

  const trendAxis = useMemo(() => {
    if (trendSeries.length === 0) {
      return null;
    }
    const values = trendSeries.map((item) => item.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const mid = (min + max) / 2;
    const startTime = trendSeries[0]?.time ?? '';
    const endTime = trendSeries[trendSeries.length - 1]?.time ?? '';
    return {
      min,
      mid,
      max,
      startTime: formatDateTimeInUserTimeZone(startTime),
      endTime: formatDateTimeInUserTimeZone(endTime),
    };
  }, [trendSeries]);

  return (
    <PageContainer title={false} breadcrumbRender={false} pageHeaderRender={false}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Row
          align="middle"
          justify="space-between"
          wrap
          style={{
            paddingBottom: 8,
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <Col flex="auto">
            <Typography.Title level={3} style={{ margin: 0, fontWeight: 600 }}>
              Geneva Air Quality Monitoring Dashboard
            </Typography.Title>
            <Typography.Text type="secondary" style={{ fontSize: 14 }}>
              BluePrint Geneva Demo
            </Typography.Text>
          </Col>
          <Col>
            <Space align="center" size="middle" wrap>
              <Tag
                color="blue"
                style={{ cursor: 'pointer' }}
                onClick={() => history.push('/login?mode=login')}
              >
                Admin Login
              </Tag>
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                Last updated: {formatDateTimeInUserTimeZone(sensors[0]?.lastUpdated)}
              </Typography.Text>
              <Tag>{userTimeZone}</Tag>
              <Tag color="processing">Online</Tag>
              <Tag color={fetchError ? 'error' : streamConnected ? 'success' : 'warning'}>
                {fetchError ? 'Fetch Error' : streamConnected ? 'Live' : 'Reconnecting'}
              </Tag>
            </Space>
          </Col>
        </Row>

        <Row gutter={[16, 16]}>
          <Col xs={24} lg={17}>
            <Card
              title="Monitoring Map"
              styles={{ body: { padding: 0 } }}
              style={{ borderRadius: 8 }}
            >
              <MapContainer
                center={GENEVA_CENTER}
                zoom={13}
                style={{ height: 560, width: '100%', borderRadius: 8 }}
                scrollWheelZoom
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {selected ? (
                  <MapFocusController lat={selected.lat} lng={selected.lng} focusSeq={focusSeq} />
                ) : null}
                {sensors.map((sensor) => {
                  const active = selectedId === sensor.id;
                  return (
                    <CircleMarker
                      key={sensor.id}
                      center={[sensor.lat, sensor.lng]}
                      radius={active ? 10 : 7}
                      pathOptions={{
                        color: '#ffffff',
                        weight: active ? 3 : 2,
                        fillColor: markerColor(sensor.status),
                        fillOpacity: 0.95,
                      }}
                      eventHandlers={{
                        click: () => setSelectedId(sensor.id),
                      }}
                    >
                      <Popup>
                        <Space direction="vertical" size={2}>
                          <Typography.Text strong>{sensor.name}</Typography.Text>
                          <Tag {...statusTagProps(sensor.status)} />
                        </Space>
                      </Popup>
                    </CircleMarker>
                  );
                })}
              </MapContainer>
            </Card>
          </Col>

          <Col xs={24} lg={7}>
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Card
                title="Sensor Details"
                styles={{ body: { minHeight: 120 } }}
                style={{ borderRadius: 8 }}
              >
                {!selected ? (
                  <Typography.Text type="secondary">
                    Select a sensor on the map
                  </Typography.Text>
                ) : (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    <div>
                      <Typography.Title level={5} style={{ margin: '0 0 8px' }}>
                        {selected.name}
                      </Typography.Title>
                      <Space size="small" wrap>
                        <Tag {...statusTagProps(selected.status)} />
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Last updated: {formatDateTimeInUserTimeZone(selected.lastUpdated)}
                        </Typography.Text>
                      </Space>
                    </div>

                    <Row gutter={[8, 8]}>
                      <Col span={12}>
                        <Card
                          size="small"
                          styles={{ body: { padding: 12 } }}
                          hoverable
                          onClick={() => setTrendMetric('methane')}
                          style={
                            trendMetric === 'methane'
                              ? { borderColor: '#1677ff', boxShadow: '0 0 0 1px #1677ff inset' }
                              : undefined
                          }
                        >
                          <Statistic
                            title="CH₄"
                            value={selected.status === 'offline' ? '—' : selected.methane}
                            suffix={selected.status === 'offline' ? undefined : ' ppm'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card
                          size="small"
                          styles={{ body: { padding: 12 } }}
                          hoverable
                          onClick={() => setTrendMetric('h2s')}
                          style={
                            trendMetric === 'h2s'
                              ? { borderColor: '#1677ff', boxShadow: '0 0 0 1px #1677ff inset' }
                              : undefined
                          }
                        >
                          <Statistic
                            title="H₂S"
                            value={selected.status === 'offline' ? '—' : selected.h2s}
                            suffix={selected.status === 'offline' ? undefined : ' ppm'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card
                          size="small"
                          styles={{ body: { padding: 12 } }}
                          hoverable
                          onClick={() => setTrendMetric('voc')}
                          style={
                            trendMetric === 'voc'
                              ? { borderColor: '#1677ff', boxShadow: '0 0 0 1px #1677ff inset' }
                              : undefined
                          }
                        >
                          <Statistic
                            title="VOC"
                            value={selected.status === 'offline' ? '—' : selected.voc}
                            suffix={selected.status === 'offline' ? undefined : ' ppb'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card
                          size="small"
                          styles={{ body: { padding: 12 } }}
                          hoverable
                          onClick={() => setTrendMetric('nox')}
                          style={
                            trendMetric === 'nox'
                              ? { borderColor: '#1677ff', boxShadow: '0 0 0 1px #1677ff inset' }
                              : undefined
                          }
                        >
                          <Statistic
                            title="NOx"
                            value={selected.status === 'offline' ? '—' : selected.nox}
                            suffix={selected.status === 'offline' ? undefined : ' ppb'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card
                          size="small"
                          styles={{ body: { padding: 12 } }}
                          hoverable
                          onClick={() => setTrendMetric('temperature')}
                          style={
                            trendMetric === 'temperature'
                              ? { borderColor: '#1677ff', boxShadow: '0 0 0 1px #1677ff inset' }
                              : undefined
                          }
                        >
                          <Statistic
                            title="Temp"
                            value={selected.status === 'offline' ? '—' : selected.temperature}
                            suffix={selected.status === 'offline' ? undefined : ' °C'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card
                          size="small"
                          styles={{ body: { padding: 12 } }}
                          hoverable
                          onClick={() => setTrendMetric('humidity')}
                          style={
                            trendMetric === 'humidity'
                              ? { borderColor: '#1677ff', boxShadow: '0 0 0 1px #1677ff inset' }
                              : undefined
                          }
                        >
                          <Statistic
                            title="Humidity"
                            value={selected.status === 'offline' ? '—' : selected.humidity}
                            suffix={selected.status === 'offline' ? undefined : ' %'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                    </Row>

                    <Card
                      title={`Trend (Last 24h) - ${trendConfig.label} (${trendConfig.unit})`}
                      size="small"
                      styles={{ body: { padding: 12 } }}
                    >
                      <div
                        style={{
                          height: 140,
                          background: '#fafafa',
                          borderRadius: 4,
                          border: '1px dashed #d9d9d9',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        }}
                      >
                        {trendLoading ? (
                          <Typography.Text type="secondary">Loading trend...</Typography.Text>
                        ) : trendPoints.circles.length === 0 ? (
                          <Typography.Text type="secondary">No trend data in last 24h</Typography.Text>
                        ) : (
                          <svg width="100%" height="100%" viewBox="0 0 760 180" preserveAspectRatio="none">
                            {trendAxis ? (
                              <>
                                <line x1="48" y1="16" x2="48" y2="152" stroke="#d9d9d9" strokeWidth="1" />
                                <line x1="48" y1="152" x2="744" y2="152" stroke="#d9d9d9" strokeWidth="1" />
                                <text x="4" y="22" fill="#8c8c8c" fontSize="10">
                                  {trendAxis.max.toFixed(2)}
                                </text>
                                <text x="4" y="88" fill="#8c8c8c" fontSize="10">
                                  {trendAxis.mid.toFixed(2)}
                                </text>
                                <text x="4" y="154" fill="#8c8c8c" fontSize="10">
                                  {trendAxis.min.toFixed(2)}
                                </text>
                                <text x="48" y="172" fill="#8c8c8c" fontSize="10">
                                  {trendAxis.startTime}
                                </text>
                                <text x="560" y="172" fill="#8c8c8c" fontSize="10">
                                  {trendAxis.endTime}
                                </text>
                              </>
                            ) : null}
                            <polyline
                              points={trendPoints.polyline}
                              fill="none"
                              stroke="#1677ff"
                              strokeWidth="2"
                              strokeLinejoin="round"
                              strokeLinecap="round"
                            />
                            {trendPoints.circles.map((p, idx) => (
                              <circle key={idx} cx={p.x} cy={p.y} r="3" fill="#1677ff">
                                <title>{`${formatDateTimeInUserTimeZone(p.time)}\n${trendConfig.label}: ${p.value} ${trendConfig.unit}`}</title>
                              </circle>
                            ))}
                          </svg>
                        )}
                      </div>
                    </Card>

                    <Card title="Device Health" size="small">
                      <Space direction="vertical" size={8} style={{ width: '100%' }}>
                        <Row justify="space-between">
                          <Typography.Text type="secondary">Signal strength</Typography.Text>
                          <Typography.Text>Good</Typography.Text>
                        </Row>
                        <Row justify="space-between">
                          <Typography.Text type="secondary">Power</Typography.Text>
                          <Typography.Text>Stable</Typography.Text>
                        </Row>
                        <Row justify="space-between">
                          <Typography.Text type="secondary">Data uplink</Typography.Text>
                          <Typography.Text>Active</Typography.Text>
                        </Row>
                      </Space>
                    </Card>
                  </Space>
                )}
              </Card>
            </Space>
          </Col>
        </Row>
        <Card title="Sensor List">
          <Table<Sensor>
            rowKey="id"
            columns={columns}
            dataSource={sensors}
            pagination={{ pageSize: 8 }}
            onRow={(record) => ({
              onClick: () => setSelectedId(record.id),
            })}
          />
        </Card>
        <Card title="History Query (Last 24 Hours)">
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Space wrap>
              <Select
                style={{ minWidth: 220 }}
                placeholder="Select device"
                value={historyDeviceId || undefined}
                onChange={(value) => setHistoryDeviceId(value)}
                options={sensors.map((sensor) => ({
                  value: sensor.id,
                  label: `${sensor.name} (${sensor.id})`,
                }))}
              />
              <InputNumber
                min={1}
                max={NON_ADMIN_HISTORY_MAX_HOURS}
                value={historyHours}
                onChange={(value) => setHistoryHours(Number(value) || 1)}
                addonAfter="hours"
              />
              <Button type="primary" onClick={handleQueryHistory} loading={historyLoading}>
                Query History
              </Button>
              <Button onClick={handleExportHistory} disabled={historyRows.length === 0}>
                Export CSV
              </Button>
            </Space>
            <Table<ApiReading>
              rowKey={(row) => `${row.device_id}-${row.id}-${row.created_at}`}
              columns={historyColumns}
              dataSource={historyRows}
              loading={historyLoading}
              pagination={{ pageSize: 8 }}
            />
          </Space>
        </Card>
      </Space>
    </PageContainer>
  );
};

export default Welcome;
