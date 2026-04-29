import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Col, Row, Space, Statistic, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { history } from '@umijs/max';
import type { LatLngExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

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

const MapFocusController: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => {
  const map = useMap();

  useEffect(() => {
    map.flyTo([lat, lng], Math.max(map.getZoom(), 15), {
      animate: true,
      duration: 0.8,
    });
  }, [lat, lng, map]);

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
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);

  const loadReadings = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3000/api/readings');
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
              `http://localhost:3000/api/devices/${encodeURIComponent(sensor.id)}/profile`,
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
    const eventSource = new EventSource('http://localhost:3000/api/readings/stream');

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

  const selected = useMemo(
    () => sensors.find((s) => s.id === selectedId) ?? null,
    [selectedId, sensors],
  );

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
      { title: 'Last Updated', dataIndex: 'lastUpdated', key: 'lastUpdated' },
      {
        title: 'Map',
        key: 'map',
        render: (_, row) => (
          <Button size="small" onClick={() => setSelectedId(row.id)}>
            Locate on Map
          </Button>
        ),
      },
    ],
    [],
  );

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
                Last updated: {sensors[0]?.lastUpdated ?? 'N/A'}
              </Typography.Text>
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
                {selected ? <MapFocusController lat={selected.lat} lng={selected.lng} /> : null}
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
                          Last updated: {selected.lastUpdated}
                        </Typography.Text>
                      </Space>
                    </div>

                    <Row gutter={[8, 8]}>
                      <Col span={12}>
                        <Card size="small" styles={{ body: { padding: 12 } }}>
                          <Statistic
                            title="CH₄"
                            value={selected.status === 'offline' ? '—' : selected.methane}
                            suffix={selected.status === 'offline' ? undefined : ' ppm'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card size="small" styles={{ body: { padding: 12 } }}>
                          <Statistic
                            title="H₂S"
                            value={selected.status === 'offline' ? '—' : selected.h2s}
                            suffix={selected.status === 'offline' ? undefined : ' ppm'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card size="small" styles={{ body: { padding: 12 } }}>
                          <Statistic
                            title="VOC"
                            value={selected.status === 'offline' ? '—' : selected.voc}
                            suffix={selected.status === 'offline' ? undefined : ' ppb'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card size="small" styles={{ body: { padding: 12 } }}>
                          <Statistic
                            title="NOx"
                            value={selected.status === 'offline' ? '—' : selected.nox}
                            suffix={selected.status === 'offline' ? undefined : ' ppb'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card size="small" styles={{ body: { padding: 12 } }}>
                          <Statistic
                            title="Temp"
                            value={selected.status === 'offline' ? '—' : selected.temperature}
                            suffix={selected.status === 'offline' ? undefined : ' °C'}
                            valueStyle={{ fontSize: 18 }}
                          />
                        </Card>
                      </Col>
                      <Col span={12}>
                        <Card size="small" styles={{ body: { padding: 12 } }}>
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
                      title="Trend (Last 24h)"
                      size="small"
                      styles={{ body: { padding: 12 } }}
                    >
                      <div
                        style={{
                          height: 140,
                          background: '#fafafa',
                          borderRadius: 4,
                          border: '1px dashed #d9d9d9',
                        }}
                      />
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
      </Space>
    </PageContainer>
  );
};

export default Welcome;
