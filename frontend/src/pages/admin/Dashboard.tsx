import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Col, Row, Select, Space, Statistic, Table, Tag, Typography, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { history } from '@umijs/max';
import type { LatLngExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { buildApiUrl } from '@/utils/apiBase';
import { formatDateTimeInUserTimeZone, getUserTimeZone } from '@/utils/time';

type SensorStatus = 'normal' | 'warning' | 'alert' | 'offline';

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
const ADMIN_HISTORY_MAX_HOURS = 24 * 30;
const ADMIN_TREND_WINDOW_HOURS = 24;
const ADMIN_HISTORY_OPTIONS = [
  { value: 24, label: 'Last 24 Hours' },
  { value: 72, label: 'Last 3 Days' },
  { value: 168, label: 'Last 7 Days' },
  { value: 360, label: 'Last 15 Days' },
  { value: 720, label: 'Last 30 Days' },
];
type TrendMetric = 'methane' | 'h2s' | 'voc' | 'nox' | 'temperature' | 'humidity';

type DeviceRow = {
  key: string;
  deviceId: string;
  displayName?: string;
  name: string;
  status: SensorStatus;
  methane: number;
  h2s: number;
  voc: number;
  nox: number;
  temperature: number;
  humidity: number;
  lat: number;
  lng: number;
  lastUpdated: string;
};

type DeviceProfileResponse = {
  message: string;
  data: {
    device_id: string;
    display_name: string;
    profile_lat: number | null;
    profile_lng: number | null;
  };
};

const GENEVA_CENTER: LatLngExpression = [42.8689, -76.985];

const statusColorMap: Record<SensorStatus, string> = {
  normal: 'success',
  warning: 'warning',
  alert: 'error',
  offline: 'default',
};

const markerColorMap: Record<SensorStatus, string> = {
  normal: '#52c41a',
  warning: '#fa8c16',
  alert: '#f5222d',
  offline: '#8c8c8c',
};

const statusTagProps = (status: SensorStatus): { color: string; children: string } => {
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
};

const MapFocusController: React.FC<{
  lat: number;
  lng: number;
  focusSeq: number;
}> = ({ lat, lng, focusSeq }) => {
  const map = useMap();

  useEffect(() => {
    map.flyTo([lat, lng], Math.max(map.getZoom(), 15), {
      animate: true,
      duration: 0.8,
    });
  }, [lat, lng, map, focusSeq]);

  return null;
};

const toDeviceRows = (readings: ApiReading[]): DeviceRow[] => {
  const latestMap = new Map<string, ApiReading>();
  for (const item of readings) {
    if (!item.device_id) continue;
    const prev = latestMap.get(item.device_id);
    if (!prev || new Date(item.created_at).getTime() > new Date(prev.created_at).getTime()) {
      latestMap.set(item.device_id, item);
    }
  }

  return Array.from(latestMap.values())
    .map((item) => ({
      key: item.device_id,
      deviceId: item.device_id,
      name: item.name ?? item.device_id,
      status: item.status ?? 'offline',
      methane: item.methane ?? 0,
      h2s: item.h2s ?? 0,
      voc: item.voc ?? 0,
      nox: item.nox ?? 0,
      temperature: item.temperature ?? 0,
      humidity: item.humidity ?? 0,
      lat: item.lat ?? GENEVA_CENTER[0],
      lng: item.lng ?? GENEVA_CENTER[1],
      lastUpdated: item.created_at,
    }))
    .sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime());
};

const AdminDashboard: React.FC = () => {
  const userTimeZone = useMemo(() => getUserTimeZone(), []);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusSeq, setFocusSeq] = useState(0);
  const [streamConnected, setStreamConnected] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [historyRows, setHistoryRows] = useState<ApiReading[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyDeviceId, setHistoryDeviceId] = useState<string | null>(null);
  const [historyHours, setHistoryHours] = useState<number>(24);
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('methane');
  const [trendRows, setTrendRows] = useState<ApiReading[]>([]);
  const [trendLoading, setTrendLoading] = useState(false);
  const adminName =
    typeof window !== 'undefined' ? window.localStorage.getItem('admin_username') : null;

  const loadReadings = useCallback(async () => {
    try {
      const response = await fetch(buildApiUrl('/api/readings'));
      if (!response.ok) {
        throw new Error(`Failed to fetch readings: ${response.status}`);
      }
      const payload = (await response.json()) as ApiResponse;
      const baseRows = toDeviceRows(payload.data);
      const rowsWithProfiles = await Promise.all(
        baseRows.map(async (row) => {
          try {
            const profileRes = await fetch(
              buildApiUrl(`/api/devices/${encodeURIComponent(row.deviceId)}/profile`),
            );
            if (!profileRes.ok) return row;
            const profilePayload = (await profileRes.json()) as DeviceProfileResponse;
            const displayName = profilePayload.data.display_name?.trim();
            return {
              ...row,
              displayName: displayName || undefined,
              name: displayName || row.name,
              lat:
                typeof profilePayload.data.profile_lat === 'number' ? profilePayload.data.profile_lat : row.lat,
              lng:
                typeof profilePayload.data.profile_lng === 'number' ? profilePayload.data.profile_lng : row.lng,
            };
          } catch {
            return row;
          }
        }),
      );
      setDevices(rowsWithProfiles);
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
    eventSource.addEventListener('connected', () => setStreamConnected(true));
    eventSource.addEventListener('reading-created', () => {
      loadReadings();
    });
    eventSource.onerror = () => setStreamConnected(false);
    return () => {
      eventSource.close();
      setStreamConnected(false);
    };
  }, [loadReadings]);

  useEffect(() => {
    if (selectedId && !devices.some((d) => d.deviceId === selectedId)) {
      setSelectedId(null);
    }
  }, [devices, selectedId]);

  useEffect(() => {
    if (!historyDeviceId && devices.length > 0) {
      setHistoryDeviceId(devices[0].deviceId);
    }
  }, [historyDeviceId, devices]);

  useEffect(() => {
    if (!selectedId && devices.length > 0) {
      setSelectedId(devices[0].deviceId);
    }
  }, [selectedId, devices]);

  const columns: ColumnsType<DeviceRow> = useMemo(
    () => [
      {
        title: 'Device ID',
        dataIndex: 'deviceId',
        key: 'deviceId',
      },
      {
        title: 'Device Name',
        dataIndex: 'name',
        key: 'name',
      },
      {
        title: 'Status',
        key: 'status',
        render: (_, row) => <Tag color={statusColorMap[row.status]}>{row.status.toUpperCase()}</Tag>,
      },
      {
        title: 'CH4 (ppm)',
        dataIndex: 'methane',
        key: 'methane',
      },
      {
        title: 'Temp (C)',
        dataIndex: 'temperature',
        key: 'temperature',
      },
      {
        title: 'Last Updated',
        dataIndex: 'lastUpdated',
        key: 'lastUpdated',
        render: (value: string) => formatDateTimeInUserTimeZone(value),
      },
      {
        title: 'Action',
        key: 'action',
        render: (_, row) => (
          <Button type="primary" size="small" onClick={() => history.push(`/admin/device/${row.deviceId}`)}>
            Review
          </Button>
        ),
      },
      {
        title: 'Map',
        key: 'map',
        render: (_, row) => (
          <Button
            size="small"
            onClick={() => {
              setSelectedId(row.deviceId);
              setFocusSeq((prev) => prev + 1);
            }}
          >
            Locate on Map
          </Button>
        ),
      },
    ],
    [],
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
      { title: 'VOC', dataIndex: 'voc', key: 'voc' },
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

    const safeHours = Math.max(1, Math.min(ADMIN_HISTORY_MAX_HOURS, historyHours || 24));
    if (safeHours !== historyHours) {
      setHistoryHours(safeHours);
      message.info('Admin history window is limited to 30 days');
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

  const escapeCsvValue = useCallback((value: string | number | null | undefined) => {
    if (value === null || value === undefined) return '';
    const text = String(value);
    if (text.includes('"') || text.includes(',') || text.includes('\n')) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  }, []);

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
    const fileName = `${historyDeviceId}_admin_${historyHours}h_${fileTime}.csv`;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
    message.success('History data exported');
  }, [escapeCsvValue, historyDeviceId, historyHours, historyRows]);

  const focusedDevice = selectedId ? devices.find((d) => d.deviceId === selectedId) ?? null : null;

  useEffect(() => {
    const loadTrend = async () => {
      if (!focusedDevice?.deviceId) {
        setTrendRows([]);
        return;
      }
      setTrendLoading(true);
      try {
        const response = await fetch(
          buildApiUrl(
            `/api/readings?device_id=${encodeURIComponent(focusedDevice.deviceId)}&hours=${ADMIN_TREND_WINDOW_HOURS}`,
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
  }, [focusedDevice?.deviceId]);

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
      voc: '',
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
        <Card>
          <Space size="middle" wrap>
            <Typography.Title level={3} style={{ margin: 0 }}>
              Admin Dashboard
            </Typography.Title>
            <Typography.Text type="secondary">
              Welcome, {adminName || 'Manager'}
            </Typography.Text>
            <Tag color={streamConnected ? 'success' : 'warning'}>
              {streamConnected ? 'Live Stream Connected' : 'Stream Reconnecting'}
            </Tag>
            <Tag>{userTimeZone}</Tag>
            {fetchError ? <Tag color="error">{fetchError}</Tag> : null}
          </Space>
        </Card>

        <Row gutter={[16, 16]}>
          <Col xs={24} lg={17}>
            <Card title="Monitoring Map" styles={{ body: { padding: 0 } }} style={{ borderRadius: 8 }}>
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
                {focusedDevice ? (
                  <MapFocusController
                    lat={focusedDevice.lat}
                    lng={focusedDevice.lng}
                    focusSeq={focusSeq}
                  />
                ) : null}
                {devices.map((device) => {
                  const active = selectedId === device.deviceId;
                  return (
                    <CircleMarker
                      key={device.deviceId}
                      center={[device.lat, device.lng]}
                      radius={active ? 10 : 7}
                      pathOptions={{
                        color: '#fff',
                        weight: active ? 3 : 2,
                        fillColor: markerColorMap[device.status],
                        fillOpacity: 0.95,
                      }}
                      eventHandlers={{
                        click: () => setSelectedId(device.deviceId),
                      }}
                    >
                      <Popup>
                        <Space direction="vertical" size={2}>
                          <Typography.Text strong>{device.name}</Typography.Text>
                          <Typography.Text type="secondary">{device.deviceId}</Typography.Text>
                          <Tag color={statusColorMap[device.status]}>{device.status.toUpperCase()}</Tag>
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
              <Card title="Sensor Details" styles={{ body: { minHeight: 120 } }} style={{ borderRadius: 8 }}>
                {!focusedDevice ? (
                  <Typography.Text type="secondary">Select a sensor on the map</Typography.Text>
                ) : (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    <div>
                      <Typography.Title level={5} style={{ margin: '0 0 8px' }}>
                        {focusedDevice.name}
                      </Typography.Title>
                      <Space size="small" wrap>
                        <Tag {...statusTagProps(focusedDevice.status)} />
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Last updated: {formatDateTimeInUserTimeZone(focusedDevice.lastUpdated)}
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
                          <Statistic title="CH₄" value={focusedDevice.methane} suffix=" ppm" valueStyle={{ fontSize: 18 }} />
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
                          <Statistic title="H₂S" value={focusedDevice.h2s} suffix=" ppm" valueStyle={{ fontSize: 18 }} />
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
                          <Statistic title="VOC" value={focusedDevice.voc} valueStyle={{ fontSize: 18 }} />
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
                          <Statistic title="NOx" value={focusedDevice.nox} suffix=" ppb" valueStyle={{ fontSize: 18 }} />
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
                            value={focusedDevice.temperature}
                            suffix=" °C"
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
                            value={focusedDevice.humidity}
                            suffix=" %"
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                    </Row>

                    <Card
                      title={`Trend (Last 24h) - ${trendConfig.label}${trendConfig.unit ? ` (${trendConfig.unit})` : ''}`}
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
                                <title>{`${formatDateTimeInUserTimeZone(p.time)}\n${trendConfig.label}: ${p.value}${trendConfig.unit ? ` ${trendConfig.unit}` : ''}`}</title>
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

        <Card title="Device List">
          <Table<DeviceRow>
            rowKey="deviceId"
            columns={columns}
            dataSource={devices}
            pagination={{ pageSize: 8 }}
            onRow={(record) => ({
              onClick: () => setSelectedId(record.deviceId),
            })}
          />
        </Card>
        <Card title="History Query (Up to 30 Days)">
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Space wrap>
              <Select
                style={{ minWidth: 220 }}
                placeholder="Select device"
                value={historyDeviceId || undefined}
                onChange={(value) => setHistoryDeviceId(value)}
                options={devices.map((device) => ({
                  value: device.deviceId,
                  label: `${device.name} (${device.deviceId})`,
                }))}
              />
              <Select<number>
                style={{ minWidth: 180 }}
                value={historyHours}
                onChange={(value) => setHistoryHours(value)}
                options={ADMIN_HISTORY_OPTIONS}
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
              pagination={{ pageSize: 10 }}
            />
          </Space>
        </Card>
      </Space>
    </PageContainer>
  );
};

export default AdminDashboard;
