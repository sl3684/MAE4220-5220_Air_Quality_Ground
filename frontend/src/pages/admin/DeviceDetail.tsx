import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Descriptions, Input, Space, Tag, Typography, message } from 'antd';
import { history, useParams } from '@umijs/max';
import React, { useEffect, useMemo, useState } from 'react';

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

const statusColorMap: Record<SensorStatus, string> = {
  normal: 'success',
  warning: 'warning',
  alert: 'error',
  offline: 'default',
};

const DeviceDetail: React.FC = () => {
  const { deviceId = '' } = useParams<{ deviceId: string }>();
  const [readings, setReadings] = useState<ApiReading[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [installAddress, setInstallAddress] = useState('');
  const [profileLat, setProfileLat] = useState<number | null>(null);
  const [profileLng, setProfileLng] = useState<number | null>(null);

  useEffect(() => {
    const loadDeviceProfile = async () => {
      try {
        const response = await fetch(
          `http://localhost:3000/api/devices/${encodeURIComponent(deviceId)}/profile`,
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

  const latest = useMemo(() => readings[0] ?? null, [readings]);

  const handleSaveDisplayName = async () => {
    try {
      const response = await fetch(
        `http://localhost:3000/api/devices/${encodeURIComponent(deviceId)}/profile`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            display_name: displayName.trim(),
            install_address: installAddress,
          }),
        },
      );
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
      const response = await fetch(
        `http://localhost:3000/api/devices/${encodeURIComponent(deviceId)}/profile`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            display_name: displayName,
            install_address: installAddress.trim(),
          }),
        },
      );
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
              <Descriptions.Item label="Updated At">{latest.created_at}</Descriptions.Item>
              <Descriptions.Item label="CH4 (ppm)">{latest.methane ?? 0}</Descriptions.Item>
              <Descriptions.Item label="H2S (ppm)">{latest.h2s ?? 0}</Descriptions.Item>
              <Descriptions.Item label="VOC (ppb)">{latest.voc ?? 0}</Descriptions.Item>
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
