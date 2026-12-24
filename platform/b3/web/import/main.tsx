import React from 'react';
import {createRoot} from 'react-dom/client';
import {ImportPage} from './ImportPage';
import '../style.css';
import '../identity.css';
import './import.css';

createRoot(document.getElementById('root')!).render(<ImportPage/>);
