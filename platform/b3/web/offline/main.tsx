import React from 'react';
import {createRoot} from 'react-dom/client';
import {OperatorQueue} from './OperatorQueue';
import './offline.css';

createRoot(document.getElementById('root')!).render(<OperatorQueue/>);
