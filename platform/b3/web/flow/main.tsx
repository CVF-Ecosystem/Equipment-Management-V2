import React from 'react';
import {createRoot} from 'react-dom/client';
import {FlowPage} from './FlowPage';
import './flow.css';
import '../offline/queue.css';

createRoot(document.getElementById('root')!).render(<FlowPage/>);
