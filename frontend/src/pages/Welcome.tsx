import { PageContainer } from '@ant-design/pro-components';
import { Card, Col, Row, Space, Statistic, Tag, Typography } from 'antd';
import type { LatLngExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import React, { useMemo, useState } from 'react';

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
  lat: number;
  lng: number;
};

const SENSORS: Sensor[] = [
  {
    id: 'gva-01',
    name: 'Downtown Exchange St',
    status: 'normal',
    lastUpdated: '2026-04-06 14:32:00 CET',
    methane: 1.8,
    h2s: 0.02,
    voc: 42,
    nox: 18,
    lat: 42.8698,
    lng: -76.9856,
  },
  {
    id: 'gva-02',
    name: 'Hobart Campus Station',
    status: 'warning',
    lastUpdated: '2026-04-06 14:31:45 CET',
    methane: 3.4,
    h2s: 0.08,
    voc: 118,
    nox: 45,
    lat: 42.8588,
    lng: -76.9875,
  },
  {
    id: 'gva-03',
    name: 'North Geneva Industrial',
    status: 'alert',
    lastUpdated: '2026-04-06 14:30:12 CET',
    methane: 8.1,
    h2s: 0.35,
    voc: 256,
    nox: 92,
    lat: 42.8859,
    lng: -76.9802,
  },
  {
    id: 'gva-04',
    name: 'Seneca Lake Shoreline',
    status: 'normal',
    lastUpdated: '2026-04-06 14:32:18 CET',
    methane: 1.2,
    h2s: 0.01,
    voc: 28,
    nox: 12,
    lat: 42.8752,
    lng: -76.9993,
  },
  {
    id: 'gva-05',
    name: 'Routes 5&20 Corridor',
    status: 'offline',
    lastUpdated: '2026-04-06 12:05:00 CET',
    methane: 0,
    h2s: 0,
    voc: 0,
    nox: 0,
    lat: 42.8704,
    lng: -77.0122,
  },
  {
    id: 'gva-06',
    name: 'Waterfront Pump Station',
    status: 'normal',
    lastUpdated: '2026-04-06 14:31:58 CET',
    methane: 2.1,
    h2s: 0.04,
    voc: 61,
    nox: 31,
    lat: 42.8619,
    lng: -76.9958,
  },
];

const GENEVA_CENTER: LatLngExpression = [42.8689, -76.9850];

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
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected = useMemo(
    () => SENSORS.find((s) => s.id === selectedId) ?? null,
    [selectedId],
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
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                Last updated: 2026-04-06 14:32:00 CET
              </Typography.Text>
              <Tag color="processing">Online</Tag>
              <Tag color="success">Normal</Tag>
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
                {SENSORS.map((sensor) => {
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
      </Space>
    </PageContainer>
  );
};

export default Welcome;
