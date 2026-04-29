import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { history } from '@umijs/max';
import type { LatLngExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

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

type DeviceRow = {
  key: string;
  deviceId: string;
  displayName?: string;
  name: string;
  status: SensorStatus;
  methane: number;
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

const MapFocusController: React.FC<{
  lat: number;
  lng: number;
}> = ({ lat, lng }) => {
  const map = useMap();

  useEffect(() => {
    map.flyTo([lat, lng], Math.max(map.getZoom(), 15), {
      animate: true,
      duration: 0.8,
    });
  }, [lat, lng, map]);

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
      temperature: item.temperature ?? 0,
      humidity: item.humidity ?? 0,
      lat: item.lat ?? GENEVA_CENTER[0],
      lng: item.lng ?? GENEVA_CENTER[1],
      lastUpdated: item.created_at,
    }))
    .sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime());
};

const AdminDashboard: React.FC = () => {
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const adminName =
    typeof window !== 'undefined' ? window.localStorage.getItem('admin_username') : null;

  const loadReadings = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3000/api/readings');
      if (!response.ok) {
        throw new Error(`Failed to fetch readings: ${response.status}`);
      }
      const payload = (await response.json()) as ApiResponse;
      const baseRows = toDeviceRows(payload.data);
      const rowsWithProfiles = await Promise.all(
        baseRows.map(async (row) => {
          try {
            const profileRes = await fetch(
              `http://localhost:3000/api/devices/${encodeURIComponent(row.deviceId)}/profile`,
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
    const eventSource = new EventSource('http://localhost:3000/api/readings/stream');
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
          <Button size="small" onClick={() => setSelectedId(row.deviceId)}>
            Locate on Map
          </Button>
        ),
      },
    ],
    [],
  );

  const focusedDevice = selectedId ? devices.find((d) => d.deviceId === selectedId) ?? null : null;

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
            {fetchError ? <Tag color="error">{fetchError}</Tag> : null}
          </Space>
        </Card>

        <Card title="Device Map" styles={{ body: { padding: 0 } }}>
          <MapContainer
            center={GENEVA_CENTER}
            zoom={13}
            style={{ height: 460, width: '100%' }}
            scrollWheelZoom
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {focusedDevice ? <MapFocusController lat={focusedDevice.lat} lng={focusedDevice.lng} /> : null}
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
      </Space>
    </PageContainer>
  );
};

export default AdminDashboard;
