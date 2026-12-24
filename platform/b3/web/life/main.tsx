import React from 'react';
import {createRoot} from 'react-dom/client';
import {LifePage} from './LifePage';
import './life.css';

createRoot(document.getElementById('root')!).render(<LifePage/>);
