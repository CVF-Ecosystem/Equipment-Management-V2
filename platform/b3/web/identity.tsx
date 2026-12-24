import React from 'react';
import {createRoot} from 'react-dom/client';
import {IdentityPage} from './IdentityPage';
import './style.css';
import './identity.css';

createRoot(document.getElementById('root')!).render(<IdentityPage/>);
