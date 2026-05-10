import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Descriptions, Input, Select, Space, Tag, Typography, message } from 'antd';
import { history, useParams } from '@umijs/max';
import React, { useEffect, useMemo, useState } from 'react';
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

type DeviceProfilePayload = {
  device_id: string;
  display_name: string;
  install_address: string;
  profile_lat: number | null;
  profile_lng: number | null;
  profile_updated_at: string | null;
  latest_reading: ApiReading | null;
};

type DeviceProfileResponse = {
  message: string;
  data: DeviceProfilePayload;
};
type TrendMetric = 'methane' | 'h2s' | 'voc' | 'nox' | 'temperature' | 'humidity';

const statusColorMap: Record<SensorStatus, string> = {
  normal: 'success',
  warning: 'warning',
  alert: 'error',
  offline: 'default',
};

const DeviceDetail: React.FC = () => {
  const userTimeZone = useMemo(() => getUserTimeZone(), []);
  const { deviceId = '' } = useParams<{ deviceId: string }>();
  const [readings, setReadings] = useState<ApiReading[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [installAddress, setInstallAddress] = useState('');
  const [profileLat, setProfileLat] = useState<number | null>(null);
  const [profileLng, setProfileLng] = useState<number | null>(null);
  const [trendRows, setTrendRows] = useState<ApiReading[]>([]);
  const [trendLoading, setTrendLoading] = useState(false);
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('methane');
  const [trendRange, setTrendRange] = useState<number>(24);

  useEffect(() => {
    const loadDeviceProfile = async () => {
      try {
        const response = await fetch(
          buildApiUrl(`/api/devices/${encodeURIComponent(deviceId)}/profile`),
        );
        if (!response.ok) throw new Error(`Failed to fetch device profile: ${response.status}`);
        const payload = (await response.json()) as DeviceProfileResponse;
        setDisplayName(payload.data.display_name || '');
        setInstallAddress(payload.data.install_address || '');
        setProfileLat(payload.data.profile_lat);
        setProfileLng(payload.data.profile_lng);
        setReadings(payload.data.latest_reading ? [payload.data.latest_reading] : []);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to fetch device profile');
      }
    };
    if (deviceId) loadDeviceProfile();
  }, [deviceId]);

  useEffect(() => {
    const loadTrend = async () => {
      if (!deviceId) {
        setTrendRows([]);
        return;
      }
      setTrendLoading(true);
      try {
        const response = await fetch(
          buildApiUrl(
            `/api/readings?device_id=${encodeURIComponent(deviceId)}&hours=${trendRange}`,
          ),
        );
        if (!response.ok) throw new Error(`Failed to fetch trend: ${response.status}`);
        const payload = (await response.json()) as { message: string; data: ApiReading[] };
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
  }, [deviceId, trendRange]);

  const latest = useMemo(() => readings[0] ?? null, [readings]);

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

  const handleSaveDisplayName = async () => {
    try {
      const response = await fetch(buildApiUrl(`/api/devices/${encodeURIComponent(deviceId)}/profile`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: displayName.trim(),
          install_address: installAddress,
        }),
      });
      if (!response.ok) throw new Error(`Failed to save display name: ${response.status}`);
      const payload = (await response.json()) as DeviceProfileResponse;
      setProfileLat(payload.data.profile_lat);
      setProfileLng(payload.data.profile_lng);
      message.success('Display name updated');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Failed to save display name');
    }
  };

  const handleSaveAddress = async () => {
    try {
      const response = await fetch(buildApiUrl(`/api/devices/${encodeURIComponent(deviceId)}/profile`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: displayName,
          install_address: installAddress.trim(),
        }),
      });
      if (!response.ok) throw new Error(`Failed to save address: ${response.status}`);
      const payload = (await response.json()) as DeviceProfileResponse;
      setProfileLat(payload.data.profile_lat);
      setProfileLng(payload.data.profile_lng);
      message.success('Address updated');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Failed to save address');
    }
  };

  return (
    <PageContainer title={false} breadcrumbRender={false} pageHeaderRender={false}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card>
          <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
            <Typography.Title level={3} style={{ margin: 0 }}>
              Device Review: {deviceId}
            </Typography.Title>
            <Tag>{userTimeZone}</Tag>
            <Button onClick={() => history.push('/admin')}>Back to Dashboard</Button>
          </Space>
        </Card>

        {error ? (
          <Card>
            <Tag color="error">{error}</Tag>
          </Card>
        ) : null}

        <Card title="Latest Reading">
          {!latest ? (
            <Typography.Text type="secondary">No readings found for this device.</Typography.Text>
          ) : (
            <Descriptions column={2} bordered size="small">
              <Descriptions.Item label="Device ID">{latest.device_id}</Descriptions.Item>
              <Descriptions.Item label="Name">
                {displayName || latest.name || latest.device_id}
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={statusColorMap[latest.status ?? 'offline']}>
                  {(latest.status ?? 'offline').toUpperCase()}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Updated At">
                {formatDateTimeInUserTimeZone(latest.created_at)}
              </Descriptions.Item>
              <Descriptions.Item label="CH4 (ppm)">{latest.methane ?? 0}</Descriptions.Item>
              <Descriptions.Item label="H2S (ppm)">{latest.h2s ?? 0}</Descriptions.Item>
              <Descriptions.Item label="VOC">{latest.voc ?? 0}</Descriptions.Item>
              <Descriptions.Item label="NOx (ppb)">{latest.nox ?? 0}</Descriptions.Item>
              <Descriptions.Item label="Temperature (C)">{latest.temperature ?? 0}</Descriptions.Item>
              <Descriptions.Item label="Humidity (%)">{latest.humidity ?? 0}</Descriptions.Item>
              <Descriptions.Item label="Latitude">
                {profileLat !== null ? profileLat : latest.lat ?? '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Longitude">
                {profileLng !== null ? profileLng : latest.lng ?? '-'}
              </Descriptions.Item>
            </Descriptions>
          )}
        </Card>

        <Card title={`Trend - ${trendConfig.label}${trendConfig.unit ? ` (${trendConfig.unit})` : ''}`}>
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Space wrap>
              <Select<TrendMetric>
                style={{ minWidth: 200 }}
                value={trendMetric}
                onChange={(value) => setTrendMetric(value)}
                options={[
                  { value: 'methane', label: 'CH4' },
                  { value: 'h2s', label: 'H2S' },
                  { value: 'voc', label: 'VOC' },
                  { value: 'nox', label: 'NOx' },
                  { value: 'temperature', label: 'Temp' },
                  { value: 'humidity', label: 'Humidity' },
                ]}
              />
              <Select<number>
                style={{ minWidth: 180 }}
                value={trendRange}
                onChange={(value) => setTrendRange(value)}
                options={[
                  { value: 24, label: 'Last 24 Hours' },
                  { value: 72, label: 'Last 3 Days' },
                  { value: 168, label: 'Last 7 Days' },
                  { value: 720, label: 'Last 30 Days' },
                ]}
              />
            </Space>
            <div
              style={{
                height: 180,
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
                <Typography.Text type="secondary">No trend data in selected range</Typography.Text>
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
          </Space>
        </Card>

        <Card title="Custom Display Name">
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Typography.Text type="secondary">
              Current Name: {displayName || latest?.name || latest?.device_id || '-'}
            </Typography.Text>
            <Input
              placeholder="Enter display name for this device"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <Space>
              <Button type="primary" onClick={handleSaveDisplayName}>
                Save Name
              </Button>
            </Space>
          </Space>
        </Card>

        <Card title="Updated Address">
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Typography.Text type="secondary">
              Current Address: {installAddress || '-'}
            </Typography.Text>
            <Typography.Text type="secondary">
              Geocoded Coordinates:{' '}
              {profileLat !== null && profileLng !== null ? `${profileLat.toFixed(6)}, ${profileLng.toFixed(6)}` : '-'}
            </Typography.Text>
            <Input.TextArea
              rows={3}
              placeholder="Enter installation address for this device"
              value={installAddress}
              onChange={(e) => setInstallAddress(e.target.value)}
            />
            <Space>
              <Button type="primary" onClick={handleSaveAddress}>
                Save Address
              </Button>
            </Space>
          </Space>
        </Card>
      </Space>
    </PageContainer>
  );
};

export default DeviceDetail;
