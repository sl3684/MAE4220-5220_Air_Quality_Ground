import { LoginForm, ProFormText } from '@ant-design/pro-components';
import {
  Helmet,
  SelectLang,
  history,
  useIntl,
  useLocation,
} from '@umijs/max';
import { Button, Tabs, message } from 'antd';
import { createStyles } from 'antd-style';
import React, { useMemo } from 'react';
import { Footer } from '@/components';
import Settings from '../../../../config/defaultSettings';

const useStyles = createStyles(({ token }) => {
  return {
    action: {
      marginLeft: '8px',
      color: 'rgba(0, 0, 0, 0.2)',
      fontSize: '24px',
      verticalAlign: 'middle',
      cursor: 'pointer',
      transition: 'color 0.3s',
      '&:hover': {
        color: token.colorPrimaryActive,
      },
    },
    lang: {
      width: 42,
      height: 42,
      lineHeight: '42px',
      position: 'fixed',
      right: 16,
      borderRadius: token.borderRadius,
      ':hover': {
        backgroundColor: token.colorBgTextHover,
      },
    },
    container: {
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      overflow: 'auto',
      backgroundImage:
        "url('https://mdn.alipayobjects.com/yuyan_qk0oxh/afts/img/V-_oS6r-i7wAAAAAAAAAAAAAFl94AQBr')",
      backgroundSize: '100% 100%',
    },
  };
});

const Lang = () => {
  const { styles } = useStyles();

  return (
    <div className={styles.lang} data-lang>
      {SelectLang && <SelectLang />}
    </div>
  );
};

const Login: React.FC = () => {
  const { styles } = useStyles();
  const intl = useIntl();
  const location = useLocation();
  const modeFromQuery = useMemo(() => {
    const q = new URLSearchParams(location.search);
    const mode = q.get('mode');
    return mode === 'register' ? 'register' : 'login';
  }, [location.search]);

  const submitAuth = async (
    mode: 'login' | 'register',
    values: { username?: string; password?: string; confirmPassword?: string },
  ) => {
    const username = values.username?.trim();
    const password = values.password || '';
    const confirmPassword = values.confirmPassword || '';

    if (!username || !password) {
      message.error('请输入用户名和密码');
      return false;
    }
    if (mode === 'register' && password !== confirmPassword) {
      message.error('两次密码不一致');
      return false;
    }

    const endpoint = mode === 'register' ? '/api/admins/register' : '/api/admins/login';

    try {
      const response = await fetch(`http://localhost:3000${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const payload = (await response.json()) as {
        message?: string;
        data?: { token?: string };
      };

      if (!response.ok) {
        message.error(payload.message || `${mode === 'register' ? '注册' : '登录'}失败`);
        return false;
      }

      if (mode === 'login' && payload.data?.token) {
        localStorage.setItem('admin_token', payload.data.token);
      }
      message.success(mode === 'register' ? '注册成功，请登录' : '登录成功');
      history.push('/');
      return true;
    } catch (error) {
      message.error(error instanceof Error ? error.message : '请求失败');
      return false;
    }
  };

  return (
    <div className={styles.container}>
      <Helmet>
        <title>
          {intl.formatMessage({
            id: 'menu.login',
            defaultMessage: '登录页',
          })}
          {Settings.title && ` - ${Settings.title}`}
        </title>
      </Helmet>
      <Lang />
      <div
        style={{
          flex: '1',
          padding: '32px 0',
        }}
      >
        <LoginForm
          contentStyle={{
            minWidth: 280,
            maxWidth: '75vw',
          }}
          logo={<img alt="logo" src="/logo.svg" />}
          title="Air Quality Admin"
          subTitle="Administrator authentication"
        >
          <Tabs
            defaultActiveKey={modeFromQuery}
            items={[
              {
                key: 'login',
                label: '管理员登录',
                children: (
                  <LoginForm
                    submitter={{ searchConfig: { submitText: '登录' } }}
                    onFinish={(values) => submitAuth('login', values)}
                  >
                    <ProFormText
                      name="username"
                      placeholder="管理员用户名"
                      rules={[{ required: true, message: '请输入用户名' }]}
                    />
                    <ProFormText.Password
                      name="password"
                      placeholder="密码"
                      rules={[{ required: true, message: '请输入密码' }]}
                    />
                  </LoginForm>
                ),
              },
              {
                key: 'register',
                label: '管理员注册',
                children: (
                  <LoginForm
                    submitter={{ searchConfig: { submitText: '注册' } }}
                    onFinish={(values) => submitAuth('register', values)}
                  >
                    <ProFormText
                      name="username"
                      placeholder="管理员用户名"
                      rules={[{ required: true, message: '请输入用户名' }]}
                    />
                    <ProFormText.Password
                      name="password"
                      placeholder="密码（至少6位）"
                      rules={[{ required: true, message: '请输入密码' }]}
                    />
                    <ProFormText.Password
                      name="confirmPassword"
                      placeholder="确认密码"
                      rules={[{ required: true, message: '请确认密码' }]}
                    />
                  </LoginForm>
                ),
              },
            ]}
          />
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
            <Button onClick={() => history.push('/')}>返回首页</Button>
          </div>
        </LoginForm>
      </div>
      <Footer />
    </div>
  );
};

export default Login;
