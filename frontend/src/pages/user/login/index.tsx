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
import React, { useMemo, useState } from 'react';
import { Footer } from '@/components';
import { buildApiUrl } from '@/utils/apiBase';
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
      minHeight: '100vh',
      overflow: 'hidden',
      backgroundImage:
        "url('https://mdn.alipayobjects.com/yuyan_qk0oxh/afts/img/V-_oS6r-i7wAAAAAAAAAAAAAFl94AQBr')",
      backgroundSize: '100% 100%',
      '& .ant-pro-form-login-divider': {
        display: 'none',
      },
      '& .ant-divider': {
        display: 'none',
      },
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
  const [mode, setMode] = useState<'login' | 'register'>(modeFromQuery);

  const submitAuth = async (
    mode: 'login' | 'register',
    values: { username?: string; password?: string; confirmPassword?: string },
  ) => {
    const username = values.username?.trim();
    const password = values.password || '';
    const confirmPassword = values.confirmPassword || '';

    if (!username || !password) {
      message.error('Please enter both username and password');
      return false;
    }
    if (mode === 'register' && password !== confirmPassword) {
      message.error('Passwords do not match');
      return false;
    }

    const endpoint = mode === 'register' ? '/api/admins/register' : '/api/admins/login';

    try {
      const response = await fetch(buildApiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const payload = (await response.json()) as {
        message?: string;
        data?: { token?: string };
      };

      if (!response.ok) {
        message.error(payload.message || `${mode === 'register' ? 'Registration' : 'Login'} failed`);
        return false;
      }

      if (mode === 'login' && payload.data?.token) {
        localStorage.setItem('admin_token', payload.data.token);
        localStorage.setItem('admin_username', username);
      }
      if (mode === 'register') {
        message.success('Registration successful, please log in');
        setMode('login');
      } else {
        message.success('Login successful');
        window.location.assign('/admin');
      }
      return true;
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Request failed');
      return false;
    }
  };

  return (
    <div className={styles.container}>
      <Helmet>
        <title>
          {intl.formatMessage({
            id: 'menu.login',
            defaultMessage: 'Login',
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
          onFinish={(values) => submitAuth(mode, values)}
          submitter={{
            searchConfig: { submitText: mode === 'login' ? 'Login' : 'Register' },
          }}
          contentStyle={{
            minWidth: 280,
            maxWidth: '75vw',
          }}
          logo={<img alt="logo" src="/logo.svg" />}
          title="Air Quality Admin"
          subTitle="Administrator authentication"
        >
          <Tabs
            activeKey={mode}
            onChange={(activeKey) => setMode(activeKey as 'login' | 'register')}
            items={[
              {
                key: 'login',
                label: 'Admin Login',
                children: null,
              },
              {
                key: 'register',
                label: 'Admin Register',
                children: null,
              },
            ]}
          />
          <ProFormText
            name="username"
            placeholder="Admin username"
            rules={[{ required: true, message: 'Please enter username' }]}
          />
          <ProFormText.Password
            name="password"
            placeholder={mode === 'login' ? 'Password' : 'Password (at least 6 characters)'}
            rules={[{ required: true, message: 'Please enter password' }]}
          />
          {mode === 'register' ? (
            <ProFormText.Password
              name="confirmPassword"
              placeholder="Confirm password"
              rules={[{ required: true, message: 'Please confirm password' }]}
            />
          ) : null}
          <div style={{ textAlign: 'center', marginTop: 8, marginBottom: 14 }}>
            {mode === 'login' ? (
              <a onClick={() => setMode('register')}>Don't have an account? Go to Register</a>
            ) : (
              <a onClick={() => setMode('login')}>Already have an account? Go to Login</a>
            )}
          </div>
          <div style={{ marginTop: 24, marginBottom: 18 }}>
            <Button block size="large" onClick={() => history.push('/')}>
              Back to Home
            </Button>
          </div>
        </LoginForm>
      </div>
      <Footer />
    </div>
  );
};

export default Login;
