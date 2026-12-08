import './styles/glass.css';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { CssBaseline } from '@mui/material';
import App from './App.jsx';
import { store } from './app/store.js';
import ApiStatusBanner from './components/ApiStatusBanner.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import ThemeModeProvider from './components/ThemeModeProvider.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <ThemeModeProvider>
        <CssBaseline />
        <ErrorBoundary>
          <BrowserRouter>
            <ApiStatusBanner />
            <App />
          </BrowserRouter>
        </ErrorBoundary>
      </ThemeModeProvider>
    </Provider>
  </React.StrictMode>
);
