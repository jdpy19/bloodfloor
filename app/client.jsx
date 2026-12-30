import {createRoot} from 'react-dom/client';
import Studio from './studio';
import './globals.css';

export const root = createRoot(document.getElementById('studio'));
root.render(<Studio/>);
