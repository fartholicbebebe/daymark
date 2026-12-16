import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './styles/showcase.css';
import './styles/app.css';
import './styles/buttons.css';
import { initButtonPhysics } from './utils/buttonPhysics';
import App from './App';

initButtonPhysics();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
