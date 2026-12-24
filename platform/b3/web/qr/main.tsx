import React from 'react';
import {createRoot} from 'react-dom/client';
import {QrPage} from './QrPage';
import '../style.css';
import '../identity.css';
import './qr.css';

createRoot(document.getElementById('root')!).render(<QrPage/>);
