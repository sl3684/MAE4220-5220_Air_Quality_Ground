import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Descriptions, Space, Tag, Typography } from 'antd';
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

type ApiResponse = {
  message: string;
  data: ApiReading[];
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

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch(
          `http://localhost:3000/api/readings?device_id=${encodeURIComponent(deviceId)}`,
        );
        if (!response.ok) throw new Error(`Failed to fetch device details: ${response.status}`);
        const payload = (await response.json()) as ApiResponse;
        setReadings(payload.data);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to fetch device details');
      }
    };
    if (deviceId) load();
  }, [deviceId]);

  const latest = useMemo(() => readings[0] ?? null, [readings]);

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
              <Descriptions.Item label="Name">{latest.name ?? latest.device_id}</Descriptions.Item>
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
              <Descriptions.Item label="Latitude">{latest.lat ?? '-'}</Descriptions.Item>
              <Descriptions.Item label="Longitude">{latest.lng ?? '-'}</Descriptions.Item>
            </Descriptions>
          )}
        </Card>
      </Space>
    </PageContainer>
  );
};

export default DeviceDetail;
